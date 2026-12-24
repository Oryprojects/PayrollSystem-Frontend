import { motion } from "framer-motion";
import {
    RefreshCw,
    Calculator,
    Landmark,
    ClipboardCheck,
    FileText,
    Smartphone,
    ArrowRight,
} from "lucide-react";

const MODULES = [
    {
        icon: RefreshCw,
        title: "Attendance Sync",
        desc: "Pulls the 21st–20th cycle from HRMS with a manual Excel fallback, then reconciles against the employee master before anything is computed.",
        accent: "bg-primary-light text-brand-blue",
    },
    {
        icon: Calculator,
        title: "Salary Engine",
        desc: "Derives every earning from Annual CTC on a fixed component split, applies loss of pay by the configured formula, and rounds the way auditors expect.",
        accent: "bg-warning-light text-brand-amber-deep",
    },
    {
        icon: Landmark,
        title: "Statutory Compliance",
        desc: "PF with the ₹1,800 cap, Andhra Pradesh professional-tax slabs, and Section 192 TDS for both regimes — refreshed each financial year.",
        accent: "bg-success-light text-success",
    },
    {
        icon: ClipboardCheck,
        title: "Approvals & Audit Trail",
        desc: "Department-level manager approval on computed payroll, rejection with reasons, and an audit row for every state transition.",
        accent: "bg-danger-light text-danger",
    },
    {
        icon: FileText,
        title: "Payslips & Bank Files",
        desc: "Locked runs produce payslip PDFs, the NEFT-ready bank file and PF / PT / TDS reports from one verified dataset.",
        accent: "bg-primary-light text-brand-blue-strong",
    },
    {
        icon: Smartphone,
        title: "Employee Self-Service",
        desc: "Employees see their payslips, attendance and tax declarations themselves — no email requests to HR.",
        accent: "bg-warning-light text-warning-text",
    },
];

export default function RelatedServices() {
    return (
        <section id="services" className="py-24 bg-surface-page scroll-mt-16">
            <div className="container mx-auto px-6 max-w-7xl">
                <div className="text-center mb-14 max-w-2xl mx-auto">
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-blue mb-3">
                        Modules
                    </p>
                    <h2 className="text-3xl md:text-5xl font-bold font-display tracking-tight text-ink">
                        Six modules. <span className="text-brand-blue italic">One payroll platform.</span>
                    </h2>
                    <p className="text-ink-muted mt-4">
                        Everything a payroll month needs, wired together — no exports, no re-entry.
                    </p>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {MODULES.map((m, i) => (
                        <motion.div
                            key={m.title}
                            initial={{ opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.45, delay: (i % 3) * 0.1 }}
                            className="group rounded-2xl bg-white border border-hairline p-7 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all flex flex-col"
                        >
                            <div className={`h-12 w-12 rounded-xl ${m.accent} flex items-center justify-center mb-5`}>
                                <m.icon className="w-6 h-6" />
                            </div>
                            <h3 className="text-lg font-bold font-display text-ink mb-2.5">{m.title}</h3>
                            <p className="text-sm text-ink-muted leading-relaxed flex-1">{m.desc}</p>
                            <a
                                href="/#journey"
                                className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-blue group-hover:gap-2.5 transition-all"
                            >
                                Learn more <ArrowRight className="w-4 h-4" />
                            </a>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
