'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Leaf, LogOut, Menu, Repeat, User, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useAuth } from '@/components/AuthProvider'

interface BrandLogoProps {
  compact?: boolean
  href?: string
}

export function BrandLogo({ compact = false, href = '/' }: BrandLogoProps) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5" aria-label="NutriGenie หน้าหลัก">
      <span className="grid h-8 w-8 -rotate-[27deg] place-items-center rounded-[50%_45%_50%_42%] bg-[var(--brand)] shadow-sm lg:h-9 lg:w-9">
        <Leaf className="h-4 w-4 rotate-[27deg] text-[var(--bg)] lg:h-5 lg:w-5" />
      </span>
      {!compact && (
        <span className="font-[var(--font-kanit)] text-lg font-bold tracking-tight text-[var(--brand-ink)] lg:text-xl">
          Nutri<span className="text-[var(--brand)]">Genie</span>
        </span>
      )}
    </Link>
  )
}

export function Navbar() {
  const { user, loading, logout } = useAuth()
  const pathname = usePathname()
  const router = useRouter()
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  const isLandingPage = pathname === '/'
  const closeMenu = () => setIsMenuOpen(false)

  // ปิดเมนูมือถืออัตโนมัติเมื่อเปลี่ยนหน้า
  useEffect(() => {
    setIsMenuOpen(false)
  }, [pathname])

  // ล็อก scroll ตอนเปิดเมนูมือถือ
  useEffect(() => {
    document.body.style.overflow = isMenuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [isMenuOpen])

  const handleLogout = () => {
    logout()
    router.push('/')
    closeMenu()
  }

  const navLinkClass = (href: string, mobile = false) =>
    `inline-flex items-center gap-2 rounded-full font-medium transition-colors ${
      mobile ? 'px-3 py-2.5 text-base' : 'px-3.5 py-2 text-sm lg:text-[15px]'
    } ${
      pathname === href
        ? 'bg-[var(--accent)]/20 text-[var(--primary)]'
        : 'text-[#1F2E25] hover:text-[var(--primary)]'
    }`

  const navLinks: { href: string; label: string; icon?: typeof Leaf }[] = isLandingPage
    ? [
        { href: '#features', label: 'ฟีเจอร์' },
        { href: '#how', label: 'วิธีใช้งาน' },
        { href: '/dashboard', label: 'แดชบอร์ด' },
        { href: '/smart-swap', label: 'Smart Swap', icon: Repeat },
      ]
    : [
        { href: '/', label: 'หน้าหลัก' },
        { href: '/dashboard', label: 'แดชบอร์ด' },
        { href: '/pantry', label: 'สร้างเมนู' },
        { href: '/smart-swap', label: 'Smart Swap', icon: Repeat },
      ]

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/75 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center justify-between gap-4 px-6 lg:h-[72px] lg:px-12">
        <BrandLogo />

        <nav className="nav-desktop items-center gap-6 lg:gap-8" aria-label="เมนูหลัก">
          {navLinks.map((link) => (
            <Link key={link.href} href={link.href} className={navLinkClass(link.href)}>
              {link.icon && <link.icon className="w-4 h-4" aria-hidden="true" />}
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Desktop Actions */}
        <div className="hidden items-center gap-3 md:flex">
          {!loading &&
            (user ? (
              <>
                <Link
                  href="/profile"
                  aria-label="จัดการบัญชี"
                  aria-current={pathname === '/profile' ? 'page' : undefined}
                  className={`flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                    pathname === '/profile'
                      ? 'border-[var(--primary)] bg-[var(--accent)]/20 text-[var(--primary)] ring-2 ring-[var(--primary)]/30'
                      : 'border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[#2F523E]/10'
                  }`}
                >
                  <span className="grid size-7 place-items-center rounded-full bg-[var(--color-card)] text-[var(--primary)]">
                    <User className="w-4 h-4" />
                  </span>
                  <span className="max-w-36 truncate">{user.name}</span>
                </Link>
                <button
                  type="button"
                  className="btn-ghost px-2.5 py-2"
                  onClick={handleLogout}
                  aria-label="ออกจากระบบ"
                  title="ออกจากระบบ"
                >
                  <LogOut className="size-5" />
                </button>
              </>
            ) : (
              <>
                <Link href="/login" className="btn-ghost px-3.5 py-2 text-sm font-medium">
                  เข้าสู่ระบบ
                </Link>
                <Link href="/onboarding" className="btn-primary px-4 py-2 text-sm font-medium">
                  เริ่มใช้งาน
                </Link>
              </>
            ))}
        </div>

        {/* Mobile Toggle */}
        <button
          type="button"
          className="btn-ghost nav-mobile-toggle px-3 py-2.5"
          onClick={() => setIsMenuOpen((open) => !open)}
          aria-label={isMenuOpen ? 'ปิดเมนู' : 'เปิดเมนู'}
          aria-expanded={isMenuOpen}
        >
          {isMenuOpen ? <X className="size-6" /> : <Menu className="size-6" />}
        </button>
      </div>

      {/* Mobile Menu */}
      {isMenuOpen && (
        <div
          id="mobile-menu"
          className="border-t border-[var(--border)] bg-[var(--bg)] py-3 md:hidden"
        >
          <nav
            className="mx-auto flex w-full max-w-[1440px] flex-col gap-1 px-6 lg:px-12"
            aria-label="เมนูหลักบนมือถือ"
          >
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={navLinkClass(link.href, true)}
                onClick={closeMenu}
              >
                {link.icon && <link.icon className="w-4 h-4" aria-hidden="true" />}
                {link.label}
              </Link>
            ))}

            {!loading &&
              (user ? (
                <>
                  <Link
                    href="/profile"
                    aria-label="จัดการบัญชี"
                    aria-current={pathname === '/profile' ? 'page' : undefined}
                    onClick={closeMenu}
                    className={`mt-2 flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition ${
                      pathname === '/profile'
                        ? 'border-[var(--primary)] bg-[var(--accent)]/20 text-[var(--primary)]'
                        : 'border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[#2F523E]/10'
                    }`}
                  >
                    <span className="grid size-7 place-items-center rounded-full bg-[var(--color-card)] text-[var(--primary)]">
                      <User className="w-4 h-4" />
                    </span>
                    <span className="truncate">{user.name}</span>
                  </Link>
                  <button
                    type="button"
                    className="btn-ghost mt-2 justify-start py-3 text-base"
                    onClick={handleLogout}
                  >
                    <LogOut className="size-5" />
                    ออกจากระบบ
                  </button>
                </>
              ) : (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <Link
                    href="/login"
                    className="btn-secondary py-3 text-base font-medium"
                    onClick={closeMenu}
                  >
                    เข้าสู่ระบบ
                  </Link>
                  <Link
                    href="/onboarding"
                    className="btn-primary py-3 text-base font-medium"
                    onClick={closeMenu}
                  >
                    เริ่มใช้งาน
                  </Link>
                </div>
              ))}
          </nav>
        </div>
      )}
    </header>
  )
}