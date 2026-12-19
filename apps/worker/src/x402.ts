import type { MiddlewareHandler } from "hono";

export interface X402PaymentRequirement {
  scheme: "exact";
  network: string;
  maxAmountRequired: string;
  resource: string;
  description: string;
  mimeType: string;
  payTo: string;
  maxTimeoutSeconds: number;
  asset: string;
  extra: {
    name: string;
    version: string;
  };
}

export interface X402RouteConfig {
  priceUsd: (env: Env) => string;
  description: string;
}

/**
 * Converts a USD string like "0.002" into atomic USDC units (6 decimals -> "2000").
 */
export function usdToAtomicUsdc(usd: string): string {
  const numeric = Number.parseFloat(usd);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return "1000";
  }
  return Math.round(numeric * 1_000_000).toString();
}

function encodeBase64Json(value: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

/**
 * Edge-native x402 HTTP 402 Payment Required middleware for Cloudflare Workers.
 * Verifies & settles USDC micropayments via the configured x402 facilitator.
 */
export function x402Middleware(
  config: X402RouteConfig,
): MiddlewareHandler<{ Bindings: Env }> {
  return async (c, next) => {
    if (String(c.env.X402_ENFORCE) !== "true") {
      await next();
      return;
    }

    const priceUsd = config.priceUsd(c.env);
    const requirement: X402PaymentRequirement = {
      scheme: "exact",
      network: c.env.X402_NETWORK,
      maxAmountRequired: usdToAtomicUsdc(priceUsd),
      resource: c.req.url,
      description: config.description,
      mimeType: "application/json",
      payTo: c.env.X402_PAY_TO,
      maxTimeoutSeconds: 60,
      asset: c.env.X402_ASSET,
      extra: {
        name: "USDC",
        version: "2",
      },
    };

    const paymentHeader =
      c.req.header("PAYMENT-SIGNATURE") ?? c.req.header("X-PAYMENT");

    if (!paymentHeader) {
      const challenge = {
        x402Version: 2,
        accepts: [requirement],
        error: "Payment required via x402 protocol (USDC on Base).",
        freeAlternative:
          "Use the MIT open-source CLI (`npx vershift`) or local MCP server (`@vershift/mcp`) for free.",
      };

      c.header("PAYMENT-REQUIRED", encodeBase64Json(challenge));
      c.header("X-402-Price-USD", priceUsd);
      c.header("Cache-Control", "no-store");

      console.log(
        JSON.stringify({
          event: "x402_challenge_issued",
          path: c.req.path,
          priceUsd,
          network: c.env.X402_NETWORK,
        }),
      );

      return c.json(challenge, 402);
    }

    // Verify payment proof with the configured x402 facilitator
    const facilitatorUrl = c.env.X402_FACILITATOR_URL.replace(/\/$/, "");
    let verifyRes: Response;
    try {
      verifyRes = await fetch(`${facilitatorUrl}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          x402Version: 2,
          paymentHeader,
          paymentRequirements: requirement,
        }),
      });
    } catch (err) {
      console.error(
        JSON.stringify({
          event: "x402_facilitator_unreachable",
          error: err instanceof Error ? err.message : String(err),
        }),
      );
      return c.json(
        { error: "x402 facilitator unreachable; payment could not be verified." },
        503,
      );
    }

    if (!verifyRes.ok) {
      const detail = await verifyRes.text().catch(() => "verification failed");
      return c.json(
        {
          error: "Invalid or expired x402 payment signature",
          detail: detail.slice(0, 300),
          accepts: [requirement],
        },
        402,
      );
    }

    const verification = (await verifyRes.json()) as {
      isValid?: boolean;
      invalidReason?: string;
    };
    if (!verification.isValid) {
      return c.json(
        {
          error: verification.invalidReason ?? "Payment proof rejected by facilitator",
          accepts: [requirement],
        },
        402,
      );
    }

    await next();

    // Settle asynchronously after successful response
    if (c.res.status >= 200 && c.res.status < 300) {
      c.executionCtx.waitUntil(
        settlePayment(facilitatorUrl, paymentHeader, requirement, c.env, c.req.path, priceUsd),
      );
    }
  };
}

async function settlePayment(
  facilitatorUrl: string,
  paymentHeader: string,
  requirement: X402PaymentRequirement,
  env: Env,
  route: string,
  priceUsd: string,
): Promise<void> {
  try {
    const settleRes = await fetch(`${facilitatorUrl}/settle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        x402Version: 2,
        paymentHeader,
        paymentRequirements: requirement,
      }),
    });

    const status = settleRes.ok ? "settled" : "settle_failed";
    console.log(
      JSON.stringify({
        event: "x402_settlement",
        route,
        priceUsd,
        status,
      }),
    );

    if (env.DB) {
      await env.DB.prepare(
        "INSERT INTO api_events (id, route, payment_status, amount_usd, created_at) VALUES (?, ?, ?, ?, ?)",
      )
        .bind(crypto.randomUUID(), route, status, priceUsd, new Date().toISOString())
        .run();
    }
  } catch (err) {
    console.error(
      JSON.stringify({
        event: "x402_settlement_error",
        route,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
}
