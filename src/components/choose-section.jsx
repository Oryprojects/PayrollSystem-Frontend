import { motion } from "framer-motion";
import { Table2, ShieldCheck, GitBranch, Lock, RefreshCw, Undo2 } from "lucide-react";

const POINTS = [
    {
        icon: Table2,
        lead: "Payroll is not a spreadsheet,",
        tail: "it's a system.",
        desc: "One engine computes every figure from master data — no formulas to break, no cells to fat-finger.",
    },
    {
        icon: ShieldCheck,
        lead: "Compliance is not a checkbox,",
        tail: "it's built in.",
        desc: "PF, ESI, PT and TDS rules live in the engine and its slab tables, verified each financial year.",
    },
    {
        icon: GitBranch,
        lead: "Approval is not an email,",
        tail: "it's a workflow.",
        desc: "Department managers approve computed payroll inside the system; the run advances only when all have signed off.",
    },
    {
        icon: Lock,
        lead: "A locked run is not editable,",
        tail: "it's a record.",
        desc: "Paid cycles are immutable. Auditors get the same numbers employees were paid on — always.",
    },
    {
        icon: RefreshCw,
        lead: "Attendance is not typed in,",
        tail: "it's synced.",
        desc: "The HRMS feeds presents, paid leaves, LOP and half-days for the cycle window; Excel upload stands by as fallback.",
    },
    {
        icon: Undo2,
        lead: "A correction is not a redo,",
        tail: "it's an arrear.",
        desc: "Post-lock adjustments flow into the next cycle as arrear lines — traceable, not overwritten.",
    },
];

export default function ChooseSection() {
    return (
        <section className="py-24 bg-surface-page">
            <div className="container mx-auto px-6 max-w-7xl">
                <div className="text-center mb-14 max-w-2xl mx-auto">
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-blue mb-3">
                        Our principles
                    </p>
                    <h2 className="text-3xl md:text-5xl font-bold font-display tracking-tight text-ink">
                        Why teams <span className="text-brand-blue italic">trust OFPS.</span>
                    </h2>
                    <p className="text-ink-muted mt-4">
                        Six things we believe about payroll — and build into every release.
                    </p>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
                    {POINTS.map((p, i) => (
                        <motion.div
                            key={p.tail}
                            initial={{ opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.45, delay: (i % 3) * 0.1 }}
                            className="rounded-2xl bg-white border border-hairline p-7 shadow-card hover:shadow-card-hover hover:-translate-y-1 transition-all"
                        >
                            <div className="h-11 w-11 rounded-xl bg-primary-light flex items-center justify-center mb-5">
                                <p.icon className="w-5 h-5 text-brand-blue" />
                            </div>
                            <h3 className="font-display font-bold text-ink text-lg leading-snug">
                                {p.lead}
                                <br />
                                <span className="text-brand-blue">{p.tail}</span>
                            </h3>
                            <p className="mt-3 text-sm text-ink-muted leading-relaxed">{p.desc}</p>
                        </motion.div>
                    ))}
                </div>
            </div>
        </section>
    );
}
