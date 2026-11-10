import { z } from "zod";

/** Pre-scan context the user can attach to a scan (all optional). */
export const scanFoodCategorySchema = z.enum(["main_dish", "beverage", "snack"]);
export const scanFoodPortionSchema = z.enum(["small", "regular", "large"]);
export const scanFoodSweetnessSchema = z.enum(["0%", "25%", "50%", "100%"]);

/** One detected component of the dish, with its own nutrition contribution. */
export const scanFoodIngredientSchema = z.object({
  name: z.string().trim().min(1).max(80).describe("ชื่อส่วนประกอบภาษาไทย"),
  calories: z.number().nonnegative().describe("พลังงานของส่วนประกอบนี้ (kcal)"),
  weight_g: z.number().nonnegative().describe("น้ำหนักของส่วนประกอบนี้ (กรัม)"),
});

/**
 * Result of `POST /api/scan-food` — the nutrition estimate for one food photo.
 * Shared by the route and the scanner modal so both sides stay in sync.
 */
export const scanFoodResultSchema = z.object({
  foodName: z.string().trim().min(1).max(120).describe("ชื่ออาหารเป็นภาษาไทย"),
  totalNutrition: z.object({
    caloriesKcal: z.number().nonnegative().describe("พลังงานรวมต่อ 1 ที่ (kcal)"),
    protein_g: z.number().nonnegative().describe("โปรตีนรวม (กรัม)"),
    carbs_g: z.number().nonnegative().describe("คาร์โบไฮเดรตรวม (กรัม)"),
    fat_g: z.number().nonnegative().describe("ไขมันรวม (กรัม)"),
  }),
  ingredients: z.array(scanFoodIngredientSchema).max(30).describe("ส่วนประกอบที่ตรวจพบ"),
  healthTags: z
    .array(z.string().trim().min(1).max(40))
    .max(8)
    .describe("ป้ายโภชนาการ เช่น High Protein, Low Carb, High Sodium"),
  healthNote: z.string().trim().max(500).describe("คำแนะนำด้านสุขภาพเป็นภาษาไทย"),
});

export type ScanFoodIngredient = z.infer<typeof scanFoodIngredientSchema>;
export type ScanFoodResult = z.infer<typeof scanFoodResultSchema>;
export type ScanFoodCategory = z.infer<typeof scanFoodCategorySchema>;
export type ScanFoodPortion = z.infer<typeof scanFoodPortionSchema>;
export type ScanFoodSweetness = z.infer<typeof scanFoodSweetnessSchema>;
