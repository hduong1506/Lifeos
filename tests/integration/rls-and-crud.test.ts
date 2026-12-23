import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.TEST_SUPABASE_URL;
const anon = process.env.TEST_SUPABASE_ANON_KEY;
const service = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY;
const configured = Boolean(url && anon && service);

describe.skipIf(!configured)("Supabase Auth, RLS & CRUD integration", () => {
  let admin: SupabaseClient;
  let aliceClient: SupabaseClient;
  let bobClient: SupabaseClient;
  let aliceId = "";
  let bobId = "";

  const stamp = Date.now();
  const aliceEmail = `alice-${stamp}@lifeos.test`;
  const bobEmail = `bob-${stamp}@lifeos.test`;
  const pw = "LifeOS2026!TestPass";

  beforeAll(async () => {
    admin = createClient(url!, service!, { auth: { persistSession: false } });
    const a = await admin.auth.admin.createUser({ email: aliceEmail, password: pw, email_confirm: true, user_metadata: { full_name: "Alice" } });
    const b = await admin.auth.admin.createUser({ email: bobEmail, password: pw, email_confirm: true, user_metadata: { full_name: "Bob" } });
    aliceId = a.data.user!.id;
    bobId = b.data.user!.id;

    aliceClient = createClient(url!, anon!, { auth: { persistSession: false } });
    bobClient = createClient(url!, anon!, { auth: { persistSession: false } });
    await aliceClient.auth.signInWithPassword({ email: aliceEmail, password: pw });
    await bobClient.auth.signInWithPassword({ email: bobEmail, password: pw });
  });

  afterAll(async () => {
    if (aliceId) await admin.auth.admin.deleteUser(aliceId);
    if (bobId) await admin.auth.admin.deleteUser(bobId);
  });

  it("isolates tasks and finance data across users via RLS", async () => {
    const { data: task, error: createErr } = await aliceClient
      .from("tasks")
      .insert({ title: "Alice secret task", user_id: bobId }) // spoofed user_id must be overwritten
      .select("*")
      .single();

    expect(createErr).toBeNull();
    expect(task.user_id).toBe(aliceId);

    const { data: bobTasks } = await bobClient.from("tasks").select("*");
    expect(bobTasks).toEqual([]);

    const { error: txErr } = await aliceClient
      .from("transactions")
      .insert({ type: "expense", amount: 50000, currency: "VND", category: "Ăn uống", occurred_on: "2026-12-22" });
    expect(txErr).toBeNull();

    const { data: bobTx } = await bobClient.from("transactions").select("*");
    expect(bobTx).toEqual([]);
  });
});
