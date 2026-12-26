import webpush from "npm:web-push@3.6.7";

const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const url = Deno.env.get("SUPABASE_URL")!;

async function rpc(name: string, params: object) {
  const response = await fetch(url + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: service,
      Authorization: "Bearer " + service,
    },
    body: JSON.stringify(params),
  });
  if (!response.ok) throw new Error("RPC failed");
  if (response.status !== 204) return await response.json();
}

type Job = { booking_id: string; endpoint: string };
type Keys = { publicKey: string; privateKey: string };
const allowed = /^https:\/\/(fcm\.googleapis\.com\/(fcm\/send|wp)|updates\.push\.services\.mozilla\.com\/wpush\/v[12]|web\.push\.apple\.com)\/[A-Za-z0-9_:=.-]+$/;

async function notify(job: Job, keys: Keys): Promise<string | null> {
  if (!allowed.test(job.endpoint) || job.endpoint.length > 2048) return job.booking_id;
  // An empty push wakes the service worker. No customer data goes to the push service.
  const request = webpush.generateRequestDetails({ endpoint: job.endpoint }, null, {
    TTL: 1800,
    vapidDetails: { subject: "https://la-melanina.vercel.app", ...keys },
  });
  const result = await fetch(job.endpoint, {
    method: "POST", headers: request.headers, redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  await result.body?.cancel();
  return result.ok || [404, 410].includes(result.status) ? job.booking_id : null;
}

Deno.serve(async (req) => {
  // Only pg_net knows this credential, checked against Vault by the restricted RPC.
  const p_auth = req.headers.get("x-pix-worker");
  if (req.method !== "POST" || p_auth?.length !== 72) return new Response(null, { status: 403 });
  try {
    let batch = await rpc("claim_pix_push", { p_auth });
    if (!batch) return new Response(null, { status: 403 });
    if (batch.init) batch = await rpc("claim_pix_push", { p_auth, p_keys: webpush.generateVAPIDKeys() });
    const jobs: Job[] = batch.jobs;
    const results = await Promise.allSettled(jobs.map((job) => notify(job, batch.keys)));
    const done = results.flatMap((r) => r.status === "fulfilled" && r.value ? [r.value] : []);
    if (done.length) await rpc("finish_pix_push", { p_done: done });
    return new Response(null, { status: 204 });
  } catch {
    return new Response(null, { status: 503 });
  }
});
