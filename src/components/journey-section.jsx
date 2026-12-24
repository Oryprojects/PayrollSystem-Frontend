import { motion } from "framer-motion";
import { RefreshCw, Calculator, UserCheck, Banknote } from "lucide-react";

const STAGES = [
    {
        icon: RefreshCw,
        step: "Stage 1",
        title: "Sync",
        sub: "Attendance in",
        desc: "HRMS attendance lands for the 21st–20th window. HR reconciles, reviews and locks it.",
    },
    {
        icon: Calculator,
        step: "Stage 2",
        title: "Compute",
        sub: "Numbers derived",
        desc: "Earnings, loss of pay, PF, ESI, PT and regime-aware TDS calculated for every employee.",
    },
    {
        icon: UserCheck,
        step: "Stage 3",
        title: "Approve",
        sub: "Managers sign off",
        desc: "Department managers review computed payroll; rejections go back with a reason, on the record.",
    },
    {
        icon: Banknote,
        step: "Stage 4",
        title: "Pay",
        sub: "Locked & delivered",
        desc: "The run locks. Payslips publish to self-service, the bank file goes out, statutory reports generate.",
    },
];

export default function JourneySection() {
    return (
        <section id="journey" className="py-24 bg-white relative overflow-hidden scroll-mt-16">
            <div className="container mx-auto px-6 max-w-7xl">
                <div className="text-center mb-16 max-w-2xl mx-auto">
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-blue mb-3">
                        How it works
                    </p>
                    <h2 className="text-3xl md:text-5xl font-bold font-display tracking-tight text-ink">
                        One month, <span className="text-brand-blue italic">one governed cycle.</span>
                    </h2>
                    <p className="text-ink-muted mt-4">
                        Every payroll run moves through the same four stages — role-gated,
                        audited, and impossible to skip.
                    </p>
                </div>

                <div className="relative grid md:grid-cols-4 gap-10 md:gap-6">
                    {/* Dotted connector across the stage icons */}
                    <div
                        aria-hidden
                        className="hidden md:block absolute top-9 left-[12%] right-[12%] border-t-2 border-dashed border-primary-border"
                    />
                    {STAGES.map((s, i) => (
                        <motion.div
                            key={s.title}
                            initial={{ opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: i * 0.12 }}
                            className="flex flex-col items-center text-center"
                        >
                            <div className="relative z-10 h-[72px] w-[72px] rounded-full bg-sidebar text-white flex items-center justify-center ring-8 ring-white shadow-primary">
                                <s.icon className="w-7 h-7" />
                            </div>
                            <p className="mt-5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand-amber-deep">
                                {s.step}
                            </p>
                            <h3 className="mt-1 text-2xl font-bold font-display text-ink">{s.title}</h3>
                            <p className="text-sm font-medium text-brand-blue">{s.sub}</p>
                            <div className="mt-4 rounded-2xl border border-hairline bg-surface-page px-5 py-4 text-sm text-ink-muted leading-relaxed">
                                {s.desc}
                            </div>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
