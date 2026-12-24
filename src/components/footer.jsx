import { Mail, Phone, MapPin, Instagram, Linkedin } from "lucide-react";
import { Link } from "react-router-dom";
import oryFolksMark from "../assets/oryfolks-mark.png";

const QUICK_LINKS = [
    { name: "Home", href: "/" },
    { name: "About", href: "/#about" },
    { name: "How it works", href: "/#journey" },
    { name: "Modules", href: "/#services" },
    { name: "FAQs", href: "/#faqs" },
    { name: "Support", href: "/support" },
];

const MODULE_LINKS = [
    "Attendance Sync",
    "Salary Engine",
    "Statutory Compliance",
    "Approvals & Audit",
    "Payslips & Bank Files",
    "Employee Self-Service",
];

export default function Footer() {
    const currentYear = new Date().getFullYear();

    return (
        <footer id="contact" className="bg-sidebar pt-16 pb-8 relative overflow-hidden">
            <div className="absolute bottom-0 left-1/4 w-[480px] h-[480px] bg-brand-blue/10 rounded-full blur-[120px] pointer-events-none" />

            <div className="container mx-auto px-6 relative z-10 max-w-7xl">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12 mb-12">
                    {/* Brand */}
                    <div className="space-y-5">
                        <div className="flex items-center gap-2.5">
                            <div className="h-11 w-11 rounded-xl bg-white flex items-center justify-center shrink-0">
                                <img
                                    src={oryFolksMark}
                                    alt="Ory Folks logo"
                                    className="h-9 w-9 object-contain"
                                />
                            </div>
                            <span className="leading-tight">
                                <span className="block text-xl font-bold font-display text-white tracking-tight">
                                    OFPS
                                </span>
                                <span className="block text-[10px] uppercase tracking-[0.18em] text-white/50 -mt-0.5">
                                    Ory Folks Payroll
                                </span>
                            </span>
                        </div>
                        <p className="text-white/60 leading-relaxed text-sm">
                            Engineering payroll for Ory Folks — statutory-correct, approval-gated
                            and audit-ready, every month.
                        </p>
                        <div className="flex gap-3">
                            {[
                                {
                                    Icon: Instagram,
                                    href: "https://www.instagram.com/oryfolks_pvt_ltd?igsh=dXYxb2hxeW5sazA1",
                                },
                                { Icon: Linkedin, href: "https://www.linkedin.com/company/oryfolks/" },
                            ].map(({ Icon, href }, i) => (
                                <a
                                    key={i}
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="h-8 w-8 rounded-full bg-white/10 flex items-center justify-center text-white/60 hover:bg-brand-amber hover:text-sidebar transition-colors"
                                >
                                    <Icon className="w-4 h-4" />
                                </a>
                            ))}
                        </div>
                    </div>

                    {/* Quick links */}
                    <div>
                        <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-white/80 mb-5">
                            Quick Links
                        </h4>
                        <ul className="space-y-2.5">
                            {QUICK_LINKS.map((link) => (
                                <li key={link.name}>
                                    <Link
                                        to={link.href}
                                        className="text-white/55 hover:text-brand-amber transition-colors text-sm"
                                        onClick={(e) => {
                                            if (link.href === "/" && window.location.pathname === "/") {
                                                e.preventDefault();
                                                window.location.reload();
                                            }
                                        }}
                                    >
                                        {link.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Modules */}
                    <div>
                        <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-white/80 mb-5">
                            Modules
                        </h4>
                        <ul className="space-y-2.5">
                            {MODULE_LINKS.map((name) => (
                                <li key={name}>
                                    <Link
                                        to="/#services"
                                        className="text-white/55 hover:text-brand-amber transition-colors text-sm"
                                    >
                                        {name}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Contact */}
                    <div className="space-y-5">
                        <h4 className="text-sm font-bold uppercase tracking-[0.14em] text-white/80">
                            Contact
                        </h4>
                        <ul className="space-y-3">
                            <li className="flex items-start gap-3">
                                <Mail className="w-4 h-4 text-brand-amber shrink-0 mt-0.5" />
                                <a
                                    href="mailto:support@oryfolks.com"
                                    className="text-white/55 hover:text-white transition-colors text-sm"
                                >
                                    support@oryfolks.com
                                </a>
                            </li>
                            <li className="flex items-start gap-3">
                                <Phone className="w-4 h-4 text-brand-amber shrink-0 mt-0.5" />
                                <span className="text-white/55 text-sm">1800 572 6671</span>
                            </li>
                            <li className="flex items-start gap-3">
                                <MapPin className="w-4 h-4 text-brand-amber shrink-0 mt-0.5" />
                                <span className="text-white/55 text-sm">OryFolks Pvt Ltd, India</span>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="border-t border-white/10 pt-7 flex flex-col md:flex-row justify-between items-center gap-4">
                    <p className="text-white/40 text-xs text-center md:text-left">
                        © {currentYear} OryFolks Pvt Ltd. All rights reserved.
                    </p>
                    <div className="flex gap-6 text-xs text-white/40">
                        <a href="#" className="hover:text-white transition-colors">
                            Privacy Policy
                        </a>
                        <a href="#" className="hover:text-white transition-colors">
                            Terms of Service
                        </a>
                        <a href="#" className="hover:text-white transition-colors">
                            Cookie Policy
                        </a>
                    </div>
                </div>
            </div>
        </footer>
    );
}
