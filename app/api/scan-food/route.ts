import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { generateObjectWithFallback } from "@/lib/ai";
import { consumeQuota, getQuota, isSupabaseConfigError } from "@/lib/supabase/data";
import { SESSION_COOKIE, verifySession } from "@/lib/session";
import {
  scanFoodCategorySchema,
  scanFoodPortionSchema,
  scanFoodResultSchema,
  scanFoodSweetnessSchema,
} from "@/types/scan-food";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Gemini inline-image ceiling is ~20 MB; 8 MB keeps requests fast and safe. */
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

const CATEGORY_HINT: Record<string, string> = {
  main_dish: "จานหลัก / อาหารคาว",
  beverage: "เครื่องดื่ม",
  snack: "ของว่าง / ขนมหวาน",
};

const PORTION_HINT: Record<string, string> = {
  small: "จานเล็ก — คูณปริมาณทั้งหมดด้วย 0.75",
  regular: "จานปกติ — คูณปริมาณทั้งหมดด้วย 1.0",
  large: "จานใหญ่ — คูณปริมาณทั้งหมดด้วย 1.25",
};

const SYSTEM_PROMPT = `You are a Thai clinical nutritionist who estimates the nutrition of a single food photo.

=== METHOD ===
1. Identify the dish. If it is a Thai dish, use its Thai name (e.g. "ผัดไทยกุ้งสด", "ต้มยำกุ้งน้ำขุ่น").
2. Estimate the portion actually visible and report values for ONE serving.
3. Decompose the dish into its visible components (protein, carbs, vegetables, sauces, cooking oil, toppings). Give each a realistic weight_g and its own calories.
4. Keep the totals self-consistent: protein*4 + carbs*4 + fat*9 must be within +/-30% of caloriesKcal, and the sum of ingredient calories must be within +/-15% of caloriesKcal.
5. healthTags: pick 0-4 short English badges from this vocabulary only: "High Protein", "Low Protein", "Low Carb", "High Carb", "Low Fat", "High Fat", "High Fiber", "Low Calorie", "Balanced".
6. healthNote: one or two short THAI sentences of practical advice. Never invent medical claims.

=== USER CONTEXT PRIORITY ===
If the user supplies a dish name, ingredients, notes, category, portion multiplier or sweetness level, treat them as authoritative hints and let them override your visual guess.

=== OUTPUT ===
Return ONLY a raw, valid, parseable JSON object matching the schema — no markdown, no code fences, no commentary.
All human-readable text fields MUST be in THAI (healthTags stay in English); numbers stay numeric.`;

/** Trim + cap an optional FormData text field. */
function optionalText(value: FormDataEntryValue | null, maxLength = 200): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

/** Build the optional pre-scan context block appended to the prompt. */
function buildContextLines(form: FormData): string[] {
  const lines: string[] = [];

  const category = scanFoodCategorySchema.safeParse(form.get("category"));
  if (category.success) lines.push(`- ประเภทอาหาร: ${CATEGORY_HINT[category.data]}`);

  const sweetness = scanFoodSweetnessSchema.safeParse(form.get("sweetness"));
  if (sweetness.success) lines.push(`- ระดับความหวานที่สั่ง: ${sweetness.data}`);

  const portion = scanFoodPortionSchema.safeParse(form.get("portionSize"));
  if (portion.success) lines.push(`- ขนาดจาน: ${PORTION_HINT[portion.data]}`);

  const dishName = optionalText(form.get("userDishName"), 120);
  if (dishName) lines.push(`- ชื่อเมนูที่ผู้ใช้ระบุ: ${dishName}`);

  const userIngredients = optionalText(form.get("userIngredients"), 300);
  if (userIngredients) lines.push(`- วัตถุดิบ/โน้ตเพิ่มเติมจากผู้ใช้: ${userIngredients}`);

  return lines;
}

export async function POST(req: Request) {
  const STEP = "[POST /api/scan-food]";
  try {
    const form = await req.formData().catch(() => null);
    if (!form) {
      return NextResponse.json({ error: "ไม่พบข้อมูลฟอร์มในคำขอ" }, { status: 400 });
    }

    const image = form.get("image");
    if (!(image instanceof File) || !image.type.startsWith("image/")) {
      return NextResponse.json({ error: "กรุณาแนบไฟล์รูปภาพ (image/*)" }, { status: 400 });
    }
    if (image.size === 0 || image.size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { error: "ไฟล์รูปภาพต้องมีขนาดมากกว่า 0 และไม่เกิน 8 MB" },
        { status: 400 },
      );
    }

    // Quota is keyed off the signed session cookie — never a client-supplied email.
    const cookieStore = await cookies();
    const email = await verifySession(cookieStore.get(SESSION_COOKIE)?.value);
    if (!email) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const preCheck = await getQuota(email);
    if (preCheck.used >= preCheck.max) {
      console.warn(`${STEP} Quota exhausted for ${email}`);
      return NextResponse.json(
        {
          error: `โควต้าสแกนอาหารวันนี้หมดแล้ว (${preCheck.used}/${preCheck.max} ครั้ง) กรุณากลับมาใช้งานใหม่ในวันพรุ่งนี้`,
          quota: preCheck,
        },
        { status: 429 },
      );
    }

    const contextLines = buildContextLines(form);
    const prompt = [
      "วิเคราะห์ภาพอาหารนี้ แล้วประเมินโภชนาการต่อ 1 ที่",
      contextLines.length > 0
        ? `\n=== ข้อมูลเพิ่มเติมจากผู้ใช้ ===\n${contextLines.join("\n")}`
        : "\n(ไม่มีข้อมูลเพิ่มเติมจากผู้ใช้)",
    ].join("");

    const base64 = Buffer.from(await image.arrayBuffer()).toString("base64");

    const t0 = Date.now();
    const { object, model: modelName } = await generateObjectWithFallback({
      step: STEP,
      system: SYSTEM_PROMPT,
      prompt,
      image: { mediaType: image.type, base64 },
      schema: scanFoodResultSchema,
    });
    const t1 = Date.now();

    console.info(
      `${STEP} AI OK in ${t1 - t0}ms dish="${object.foodName}" items=${object.ingredients.length}`,
    );

    const afterQuota = await consumeQuota(email);
    if (!afterQuota.ok) {
      console.warn(`${STEP} Race condition: pre-check passed but consume failed for ${email}`);
      return NextResponse.json(
        {
          error: "โควต้าถูกใช้ไปพร้อมกันในคำขออื่นแล้ว กรุณาลองใหม่ในวันพรุ่งนี้",
          quota: afterQuota.quota,
        },
        { status: 429 },
      );
    }

    return NextResponse.json(
      {
        ...object,
        _meta: {
          remaining: afterQuota.remaining,
          date: afterQuota.quota.date,
          latencyMs: t1 - t0,
          model: `google/${modelName} (direct via @ai-sdk/google)`,
        },
      },
      { status: 200 },
    );
  } catch (error: unknown) {
    if (isSupabaseConfigError(error)) {
      console.error(`${STEP} Supabase is not configured`);
      return NextResponse.json({ error: error.message }, { status: 503 });
    }
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`${STEP} Unhandled error:`, msg, error);
    return NextResponse.json(
      {
        error: "ไม่สามารถวิเคราะห์ภาพอาหารได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง (AI vision error)",
        detail: process.env.NODE_ENV === "development" ? msg : undefined,
      },
      { status: 500 },
    );
  }
}
