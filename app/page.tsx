"use client";
import './landing.css';

import {
  ArrowRight,
  Check,
  ChevronRight,
  ShoppingBasket,
  Sparkles,
  UserCheck,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { BrandLogo } from "@/components/Navbar";

const features = [
  ["01", "แนะนำเมนูเฉพาะคุณ", "AI เข้าใจเป้าหมาย รสนิยม และข้อจำกัดของคุณ"],
  ["02", "ปลอดภัยกับสุขภาพ", "คำนวณพลังงานและกรอง NCDs ให้ทุกมื้อ"],
  ["03", "ใช้ของที่มีอยู่", "เปลี่ยนวัตถุดิบในครัวให้เป็นเมนูที่อยากกิน"],
];

const workflowSteps = [
  { num: "01", title: "บอกเราเกี่ยวกับคุณ", text: "เป้าหมาย สุขภาพ และอาหารที่ชอบ", icon: UserCheck },
  { num: "02", title: "เลือกวัตถุดิบ", text: "สิ่งที่มีอยู่ในครัวของคุณ", icon: ShoppingBasket },
  { num: "03", title: "รับเมนูจาก AI", text: "ทำตามได้จริง อร่อย และปลอดภัย", icon: Sparkles },
];

const footerFeatures = [
  ["สร้างเมนูจากวัตถุดิบ", "/pantry"],
  ["Smart Swap ปรับสูตรคลีน", "/smart-swap"],
  ["สแกนอาหารด้วย AI", "/dashboard"],
  ["แดชบอร์ดและเพลย์ลิสต์", "/dashboard"],
];

const footerNav = [
  ["ทำไมต้อง NutriGenie", "#features"],
  ["วิธีการทำงาน", "#how"],
  ["ตั้งค่าข้อมูลสุขภาพ", "/onboarding"],
  ["จัดการบัญชีผู้ใช้", "/profile"],
];

export default function Home() {
  const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  return (
    <>
    <main id="top" className="landing-page">
      <section className="hero shell">
        <div className="hero-copy">
          <div className="kicker">
            <Sparkles /> โภชนาการที่ออกแบบมาเพื่อคุณ
          </div>
          <h1>
            เปลี่ยนวัตถุดิบในครัว
            <br />
            <em>ให้เป็นเมนูของคุณ</em>
          </h1>
          <p>
            ผู้ช่วยโภชนาการ AI ที่วางแผนมื้อลดน้ำหนักอย่างปลอดภัย จากสุขภาพ
            เป้าหมาย และของที่คุณมีอยู่จริง
          </p>
          <div className="hero-actions">
            <Link href="/onboarding" className="primary-button">
              เริ่มต้นฟรี <ArrowRight />
            </Link>
            <Link href="#how" className="quiet-link">
              ดูวิธีการทำงาน <ChevronRight />
            </Link>
          </div>
          <div className="trust-row">
            <Check /> ออกแบบโดยผู้เชี่ยวชาญด้านโภชนาการ <strong>12,000+</strong>{" "}
            ผู้ใช้งาน
          </div>
        </div>
        <div className="hero-visual">
          <div className="grid-texture" />
          <div className="showcase">
            <div className="recipe-card">
              <div className="recipe-topline">
                <span className="pill">เมนูที่เหมาะกับคุณ</span>
                <span className="dots">•••</span>
              </div>
              <div className="relative my-5 h-64 overflow-hidden rounded-2xl lg:h-72">
                <Image
                  src="/salmon_avocado_bowl.png"
                  alt="แซลมอนอะโวคาโดโบวล์"
                  fill
                  sizes="(max-width: 1024px) 100vw, 540px"
                  className="object-cover"
                  priority
                />
              </div>
              <div className="recipe-copy">
                <div>
                  <p className="eyebrow">มื้อกลางวัน · 520 kcal</p>
                  <h3>แซลมอนอะโวคาโดโบวล์</h3>
                </div>
                <span className="round-button">
                  <ArrowRight />
                </span>
              </div>
              <div className="macro-row">
                <span>
                  <b>โปรตีน</b> 34g
                </span>
                <span>
                  <b>คาร์บ</b> 42g
                </span>
                <span>
                  <b>ไขมัน</b> 18g
                </span>
              </div>
            </div>
            <div className="floating-note note-one">
              <Check /> วัตถุดิบที่มีอยู่
            </div>
            <div className="floating-note note-two">
              พลังงานพอดี <b>98%</b>
            </div>
          </div>
        </div>
      </section>
      <section className="features-section shell" id="features">
        <div className="section-heading w-full flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <span className="section-label">ทำไมต้อง NutriGenie</span>
            <h2>
              สุขภาพดี
              <br />
              <em>ไม่ต้องฝืน</em>
            </h2>
          </div>
          <p className="lg:whitespace-nowrap lg:text-right">
            เราเปลี่ยนข้อมูลสุขภาพให้เป็นมื้ออาหารที่คุณอยากกินจริง ๆ
          </p>
        </div>
        <div className="features-grid">
          {features.map(([number, title, text]) => (
            <article className="feature-card" key={number}>
              <span className="step-num">{number}</span>
              <h3>{title}</h3>
              <p>{text}</p>
              <Link href="/onboarding" className="text-link">
                เริ่มต้นเลย <ArrowRight />
              </Link>
            </article>
          ))}
        </div>
      </section>
      <section className="workflow shell" id="how">
        <div className="section-heading">
          <div>
            <span className="section-label">เริ่มต้นง่าย ๆ</span>
            <h2>
              สามขั้นตอน
              <br />
              <em>สู่มื้อที่ดีขึ้น</em>
            </h2>
          </div>
        </div>
        <div className="steps">
          {workflowSteps.map(({ num, title, text, icon: Icon }) => (
            <div className="step" key={num}>
              <div className="step-head">
                <span className="step-icon">
                  <Icon />
                </span>
                <span className="step-num">{num}</span>
              </div>
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="cta-section shell">
        <div className="cta-card">
          <div>
            <span className="section-label">มื้อที่ดี เริ่มต้นที่นี่</span>
            <h2>
              พร้อมจะกินดีขึ้น
              <br />
              <em>ในแบบของคุณหรือยัง?</em>
            </h2>
          </div>
          <Link href="/onboarding" className="primary-button light">
            สร้างแผนของฉัน <ArrowRight />
          </Link>
        </div>
      </section>
      <footer className="border-t border-[#1F2E25]/10 bg-[#F4F2EC]/60">
        <div className="mx-auto w-full max-w-[1440px] px-8 pt-14 pb-8 lg:px-16 lg:pt-16 lg:pb-10">
          <div className="grid grid-cols-1 gap-8 pb-10 sm:grid-cols-2 lg:grid-cols-12 lg:gap-10 lg:pb-12">
            {/* Brand & mission */}
            <div className="lg:col-span-3">
              <BrandLogo />
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[var(--ink-soft)] lg:text-[15px]">
                ผู้ช่วยวางแผนโภชนาการอัจฉริยะ เปลี่ยนวัตถุดิบที่มีในครัวให้เป็นมื้ออาหารที่ตรงกับเป้าหมายสุขภาพและข้อจำกัดของร่างกายคุณ
              </p>
              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#2F523E]/20 bg-[#2F523E]/8 px-3.5 py-1.5 text-xs font-medium text-[#2F523E] lg:text-sm">
                <Sparkles className="h-3.5 w-3.5" />
                AI-Powered Nutrition Assistant
              </span>
            </div>

            {/* Features */}
            <nav className="lg:col-span-3" aria-label="ฟีเจอร์หลัก">
              <h3 className="mb-3.5 text-base font-bold text-[#1F2E25]">ฟีเจอร์หลัก</h3>
              <ul className="space-y-2.5 text-sm lg:text-[15px]">
                {footerFeatures.map(([label, href]) => (
                  <li key={label}>
                    <Link
                      href={href}
                      className="text-[var(--ink-soft)] transition-colors hover:text-[#2F523E]"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Navigation */}
            <nav className="lg:col-span-3" aria-label="เริ่มต้นใช้งาน">
              <h3 className="mb-3.5 text-base font-bold text-[#1F2E25]">เริ่มต้นใช้งาน</h3>
              <ul className="space-y-2.5 text-sm lg:text-[15px]">
                {footerNav.map(([label, href]) => (
                  <li key={label}>
                    <Link
                      href={href}
                      className="text-[var(--ink-soft)] transition-colors hover:text-[#2F523E]"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            {/* Health note */}
            <div className="lg:col-span-3">
              <h3 className="mb-3.5 text-base font-bold text-[#1F2E25]">ข้อแนะนำด้านโภชนาการ</h3>
              <div className="rounded-2xl border border-[#1F2E25]/8 bg-white/70 p-4 lg:p-5">
                <p className="text-xs leading-relaxed text-[var(--ink-soft)] lg:text-sm">
                  ข้อมูลพลังงานและสารอาหารคำนวณโดย AI เพื่อเป็นแนวทางในการวางแผนมื้ออาหารเท่านั้น
                  ผู้ที่มีโรคประจำตัวควรปรึกษาแพทย์หรือนักกำหนดอาหารควบคู่กัน
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-4 border-t border-[#1F2E25]/10 pt-6 text-xs lg:pt-8 sm:flex-row lg:text-sm">
            <span className="text-[var(--muted)]">© 2026 NutriGenie. All rights reserved.</span>
            <span className="text-[var(--muted)]">กินดีขึ้นในแบบของคุณ</span>
            <button
              type="button"
              onClick={scrollToTop}
              className="rounded-full border border-[#1F2E25]/15 px-4 py-2 text-xs font-medium text-[#1F2E25] transition hover:bg-[#2F523E] hover:text-white lg:text-sm"
            >
              กลับขึ้นด้านบน ↑
            </button>
          </div>
        </div>
      </footer>
    </main>
    </>
  );
}
