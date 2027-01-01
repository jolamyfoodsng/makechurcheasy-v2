"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Copy, Check, Twitter, Linkedin } from "lucide-react";
import styles from "../blog.module.css";

export function ShareBar({ title, slug }: { title: string; slug: string }) {
  const say = useTranslations();
  const [status, setStatus] = useState("");
  const url = `https://makechurcheazy.com/blog/${encodeURIComponent(slug)}`;
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus(say("ui.linkCopied"));
    } catch {
      setStatus(say("ui.couldNotCopyTheLinkCopyThe"));
    }
  }
  return <div className={styles.share}>
    <button type="button" onClick={copy}>{status === say("ui.linkCopied") ? <Check size={18}/> : <Copy size={18}/>} {say("ui.copyLink")}</button>
    <a href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" aria-label={say("ui.shareArticleOnXOpensANew")}><Twitter size={18}/></a>
    <a href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer" aria-label={say("ui.shareArticleOnLinkedinOpensANew")}><Linkedin size={18}/></a>
    <span role="status" className={styles.shareStatus}>{status}</span>
  </div>;
}
