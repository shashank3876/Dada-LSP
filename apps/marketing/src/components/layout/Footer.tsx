import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Shield,
  Building2,
  AlertCircle,
  Mail,
  Phone,
  ExternalLink,
  Clock,
} from 'lucide-react';
import { SITE_CONFIG } from '@/lib/constants';
import {
  LinkedInBadge,
  YouTubeBadge,
  InstagramBadge,
  FacebookBadge,
  WhatsAppBadge,
} from '@/components/common/SocialIcons';
import { WhatsAppIcon } from '@/components/common/WhatsAppIcon';

export default function Footer() {
  return (
    <footer className="bg-slate-950 text-slate-300 pt-16 pb-12 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-12 border-b border-slate-800">
          {/* Company info & Social Links */}
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="relative w-10 h-10 rounded-full overflow-hidden border border-orange-500/80 bg-orange-50 flex items-center justify-center shrink-0">
                <Image
                  src="/logo-square.png"
                  alt="MintBridge Logo"
                  width={40}
                  height={40}
                  className="object-cover w-full h-full"
                />
              </div>
              <div>
                <div className="leading-none">
                  <span className="font-extrabold text-lg text-orange-400 tracking-tight block">
                    MintBridge
                  </span>
                </div>
                <span className="block text-[10px] text-orange-300 font-semibold tracking-wider uppercase mt-1">
                  A Digital Lending Platform by Dada Advisory Services LLP
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              MintBridge is the enterprise digital workplace lending platform of Dada Advisory Services LLP (registered LSP). In partnership with RBI-regulated Lenders, MintBridge provides corporate employees with on-demand Earned Wage Access and low-interest personal credit.
            </p>
            <div className="flex items-center gap-2 text-xs text-slate-300 font-semibold">
              <Shield className="w-4 h-4 shrink-0 text-orange-400" />
              <span>RBI Digital Lending Directions, 2025 • Direct Lender Bank Transfer</span>
            </div>

            {/* Social Media Channels (Permanent Full-Color Official Badges) */}
            <div className="pt-2 space-y-2">
              <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider block">
                Official Social Channels
              </span>
              <div className="flex items-center gap-2.5">
                {/* LinkedIn */}
                <a
                  href={SITE_CONFIG.social.linkedin.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow MintBridge on LinkedIn"
                  title="LinkedIn"
                  className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center hover:scale-110 transition-transform shadow-xs"
                >
                  <LinkedInBadge className="w-8 h-8" />
                </a>

                {/* YouTube */}
                <a
                  href={SITE_CONFIG.social.youtube.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Subscribe to MintBridge on YouTube"
                  title="YouTube"
                  className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center hover:scale-110 transition-transform shadow-xs"
                >
                  <YouTubeBadge className="w-8 h-8" />
                </a>

                {/* Instagram */}
                <a
                  href={SITE_CONFIG.social.instagram.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Follow MintBridge on Instagram"
                  title="Instagram"
                  className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center hover:scale-110 transition-transform shadow-xs"
                >
                  <InstagramBadge className="w-8 h-8" />
                </a>

                {/* Facebook */}
                <a
                  href={SITE_CONFIG.social.facebook.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Connect with MintBridge on Facebook"
                  title="Facebook"
                  className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center hover:scale-110 transition-transform shadow-xs"
                >
                  <FacebookBadge className="w-8 h-8" />
                </a>

                {/* WhatsApp */}
                <a
                  href={SITE_CONFIG.whatsapp.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Chat with MintBridge on WhatsApp"
                  title="WhatsApp Support Desk"
                  className="w-8 h-8 rounded-lg overflow-hidden flex items-center justify-center hover:scale-110 transition-transform shadow-xs"
                >
                  <WhatsAppBadge className="w-8 h-8" />
                </a>
              </div>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-white text-xs font-bold uppercase tracking-wider mb-4 border-l-2 border-orange-500 pl-2">
              Lending Products
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-400">
              <li>
                <Link href="/products" className="hover:text-orange-400 transition-colors">
                  Loan Products Matrix & Calculators
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-orange-400 transition-colors">
                  About MintBridge (Dada Advisory)
                </Link>
              </li>
              <li>
                <Link href="/eligibility" className="hover:text-orange-400 transition-colors">
                  Eligibility & Document Criteria
                </Link>
              </li>
              <li>
                <Link href="/how-it-works" className="hover:text-orange-400 transition-colors">
                  Digital Underwriting Journey
                </Link>
              </li>
            </ul>
          </div>

          {/* Corporate & Regulatory */}
          <div>
            <h4 className="text-white text-xs font-bold uppercase tracking-wider mb-4 border-l-2 border-orange-500 pl-2">
              Corporate & Regulatory
            </h4>
            <ul className="space-y-2.5 text-xs text-slate-400">
              <li>
                <span className="text-[11px] font-semibold text-slate-300 block">Brand & Platform:</span>
                <span className="text-orange-400 font-bold">MintBridge</span>
                <span className="block text-[10px] text-slate-400">A Digital Lending Platform by Dada Advisory Services LLP</span>
              </li>
              <li>
                <span className="text-[11px] font-semibold text-slate-300 block">Operating Entity:</span>
                <span className="text-slate-200">Dada Advisory Services LLP</span>
                <span className="block text-[10px] text-slate-500">LLPIN: {SITE_CONFIG.address.llpin}</span>
              </li>
              <li>
                <span className="text-[11px] font-semibold text-slate-300 block">Institutional Lender (RE) Partner:</span>
                <a
                  href={SITE_CONFIG.nbfcPartners[0].website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-200 hover:text-orange-400 inline-flex items-center gap-1 transition-colors"
                >
                  <span>{SITE_CONFIG.nbfcPartners[0].name}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <a
                  href={SITE_CONFIG.nbfcPartners[0].dlaDisclosureUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block text-[10px] text-orange-300 hover:underline mt-0.5"
                >
                  Lender DLA &amp; LSP Disclosure →
                </a>
              </li>
              <li className="pt-1">
                <Link href="/faq" className="hover:text-orange-400 transition-colors block">
                  Fair Practices Code & KFS
                </Link>
                <Link href="/privacy" className="hover:text-orange-400 transition-colors block mt-1">
                  Privacy Policy & Data Security
                </Link>
                <Link href="/contact" className="hover:text-orange-400 transition-colors block mt-1">
                  Contact Us & Grievance Redressal
                </Link>
              </li>
            </ul>
          </div>

          {/* Helpline & Grievance */}
          <div>
            <h4 className="text-white text-xs font-bold uppercase tracking-wider mb-4 border-l-2 border-orange-500 pl-2">
              Contact & Helpline
            </h4>
            <ul className="space-y-3 text-xs text-slate-400">
              {/* Phone Line */}
              <li className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300 block">Customer Helpline:</span>
                <a
                  href={`tel:${SITE_CONFIG.phone.tel}`}
                  className="text-slate-200 hover:text-orange-400 flex items-center gap-1.5 font-medium transition-colors"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0 text-orange-400" />
                  <span>{SITE_CONFIG.phone.display}</span>
                </a>
                <span className="text-[10px] text-slate-500 block">Toll-Free: {SITE_CONFIG.phone.tollFree}</span>
              </li>

              {/* WhatsApp Support */}
              <li className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300 block">WhatsApp Desk:</span>
                <a
                  href={SITE_CONFIG.whatsapp.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-200 hover:text-orange-400 flex items-center gap-1.5 font-medium transition-colors"
                >
                  <WhatsAppIcon className="w-3.5 h-3.5 shrink-0 text-orange-400" />
                  <span>{SITE_CONFIG.whatsapp.display} (Chat Online)</span>
                </a>
              </li>

              {/* Email Support */}
              <li className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300 block">Email Support:</span>
                <a
                  href={`mailto:${SITE_CONFIG.supportEmail}`}
                  className="text-slate-200 hover:text-orange-400 flex items-center gap-1.5 font-medium break-all transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0 text-orange-400" />
                  <span>{SITE_CONFIG.supportEmail}</span>
                </a>
              </li>

              {/* Corporate Partnerships */}
              <li className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-300 block">Corporate Partnerships:</span>
                <a
                  href={`mailto:${SITE_CONFIG.partnershipsEmail}`}
                  className="text-slate-200 hover:text-orange-400 flex items-center gap-1.5 font-medium break-all transition-colors"
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0 text-orange-400" />
                  <span>{SITE_CONFIG.partnershipsEmail}</span>
                </a>
              </li>

              <li className="pt-1 text-[11px] text-slate-500 flex items-center gap-1">
                <Clock className="w-3 h-3 shrink-0" />
                <span>Hours: {SITE_CONFIG.phone.hours}</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Mandatory Regulatory LSP Disclosure */}
        <div className="mt-8 bg-slate-900/80 p-6 rounded-xl border border-slate-800 text-xs text-slate-400 leading-relaxed space-y-3">
          <div className="flex items-center gap-2 text-orange-400 font-semibold text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>Statutory Lending Service Provider (LSP) Disclosure — RBI Digital Lending Directions, 2025</span>
          </div>
          <p>
            <strong>MintBridge</strong> is the Digital Lending App (DLA) operated exclusively by <strong>Dada Advisory Services LLP</strong> as a Lending Service Provider (LSP) in compliance with the <strong>Reserve Bank of India (Digital Lending) Directions, 2025</strong>. MintBridge / Dada Advisory Services LLP does not operate as a bank or Lender, does not make binding credit underwriting decisions, and never holds, pools, receives, or disburses borrower funds in its own or any pass-through accounts.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-[11px] text-slate-300 border-t border-slate-800/80">
            <div>
              <strong>Partner Regulated Entity (RE):</strong>{' '}
              <a
                href={SITE_CONFIG.nbfcPartners[0].website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-orange-300 hover:underline"
              >
                {SITE_CONFIG.nbfcPartners[0].name}
              </a>{' '}
              (RBI Reg: {SITE_CONFIG.nbfcPartners[0].rbiReg}) • Lender Grievance: {SITE_CONFIG.nbfcPartners[0].grievanceEmail}
            </div>
            <div>
              <strong>Direct Bank-to-Bank Fund Flow:</strong> 100% of sanctioned loan proceeds are disbursed directly from the Regulated Entity&apos;s bank account to the borrower&apos;s verified bank account, and repayments flow directly to the Lender&apos;s bank account.
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 pt-2 text-[11px] text-slate-400 border-t border-slate-800/60">
            <span>Regulatory Escalation:</span>
            <a
              href={SITE_CONFIG.rbiPortals.cms}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-300 hover:underline inline-flex items-center gap-1"
            >
              <span>RBI CMS Portal (cms.rbi.org.in)</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href={SITE_CONFIG.rbiPortals.sachet}
              target="_blank"
              rel="noopener noreferrer"
              className="text-orange-300 hover:underline inline-flex items-center gap-1"
            >
              <span>RBI Sachet Portal (sachet.rbi.org.in)</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        <div className="mt-8 flex flex-col md:flex-row items-center justify-between text-xs text-slate-500 gap-4">
          <div>© {new Date().getFullYear()} MintBridge (A Digital Lending Platform by Dada Advisory Services LLP). All rights reserved.</div>
          <div className="flex gap-6">
            <Link href="/privacy" className="hover:text-orange-400 transition-colors">Privacy Policy</Link>
            <Link href="/faq" className="hover:text-orange-400 transition-colors">Fair Practices Code</Link>
            <Link href="/faq" className="hover:text-orange-400 transition-colors">Key Fact Statement (KFS)</Link>
            <Link href="/contact" className="hover:text-orange-400 transition-colors">Contact Us</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
