"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import { ArrowRight, Download, Menu, X } from "lucide-react";
import { useEffect, useState } from "react";
import styles from "./homepage.module.css";

export function Brand({ light = false }: { light?: boolean }) {
  const say = useTranslations();
  return <Link href="/" className={styles.brand} aria-label={say("ui.makechurcheazyHome")}>
    <img src={light ? "/homepage/logo-light.webp" : "/homepage/logo.webp"} alt="" width="40" height="40" />
    <span>{say.rich("ui.makechurcheazy", { c1: (chunks) => <span className={styles.brandDot}>{chunks}</span> })}</span>
  </Link>;
}

export function MarketingHeader({ homepage = false }: { homepage?: boolean }) {
  const say = useTranslations();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
        document.getElementById("marketing-menu-toggle")?.focus();
      }
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);
  const home = homepage ? "" : "/";
  const links = <><Link href="/features">{say("ui.features")}</Link><a href={`${home}#how-it-works`}>{say("ui.howItWorks")}</a><Link href="/docs">{say("ui.docs")}</Link><Link href="/pricing">{say("ui.pricing")}</Link><Link href="/blog">{say("ui.blog")}</Link><Link href="/tutorials">{say("ui.resources")} <ArrowRight size={14} /></Link></>;
  return <header className={styles.header}>
    <div className={styles.headerInner}>
      <Brand />
      <nav className={styles.desktopNav} aria-label={say("ui.mainNavigation")}>{links}</nav>
      <div className={styles.headerActions}>
        <Link className={styles.login} href="/login">{say("ui.logIn")}</Link>
        <Link className={`${styles.button} ${styles.headerDownload}`} href="/download"><Download size={16} /> {say("ui.download")}</Link>
        <button id="marketing-menu-toggle" className={styles.menuToggle} aria-label={menuOpen ? say("ui.closeNavigation") : say("ui.openNavigation")} aria-expanded={menuOpen} aria-controls="mobile-menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
      </div>
    </div>
    {menuOpen && <nav id="mobile-menu" className={styles.mobileNav} aria-label={say("ui.mobileNavigation")} onClick={() => setMenuOpen(false)}>{links}<Link href="/login">{say("ui.logIn")}</Link></nav>}
  </header>;
}

export function MarketingFooter() {
  const say = useTranslations();
  return <footer className={styles.footer}>
    <div className={styles.footerTop}>
      <div><Brand light /><p>{say("ui.forThePeopleBehindTheService3")}</p></div>
      <nav aria-label={say("ui.footerNavigation")}>
        <div><strong>{say("ui.product")}</strong><Link href="/features">{say("ui.features")}</Link><Link href="/pricing">{say("ui.pricing")}</Link><Link href="/download">{say("ui.download")}</Link><Link href="/easyworship-alternative">{say("ui.easyworshipAlternative")}</Link></div>
        <div><strong>{say("ui.resources")}</strong><Link href="/docs">{say("ui.documentation")}</Link><Link href="/blog">{say("ui.blog")}</Link><Link href="/tutorials">{say("ui.tutorials")}</Link><Link href="/support">{say("ui.support")}</Link><Link href="/about">{say("ui.about2")}</Link><Link href="/contact">{say("ui.contactUs")}</Link><Link href="/privacy">{say("ui.privacy")}</Link><Link href="/login">{say("ui.yourAccount")}</Link></div>
      </nav>
    </div>
    <div className={styles.footerBottom}><span>{say("ui.makechurcheazy2", { value: new Date().getFullYear() })}</span><span>{say("ui.madeForChurchMediaTeamsBuiltAround")}</span></div>
  </footer>;
}
