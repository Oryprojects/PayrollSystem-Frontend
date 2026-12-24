import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "react-router-dom";

const REASONS = [
    {
        num: "01",
        title: "CTC-Driven Salary Engine",
        desc: "Annual CTC breaks into Basic, HRA, conveyance, medical and special allowance on one fixed split — a single source of truth, no per-employee drift.",
    },
    {
        num: "02",
        title: "Regime-Aware TDS",
        desc: "Section 192 computed for both old and new regimes with FY 2025–26 slabs, standard deduction, 87A rebate and cess — per each employee's election.",
    },
    {
        num: "03",
        title: "Maker–Checker Workflow",
        desc: "An eight-state, role-gated lifecycle: HR prepares, managers approve department by department, and every transition is written to the audit log.",
    },
    {
        num: "04",
        title: "One-Click Artefacts",
        desc: "Payslip PDFs, the NEFT bank file and PF / PT / TDS statutory reports generated from the same locked numbers, the moment a run is approved.",
    },
];

export default function WhySection() {
    return (
        <section className="py-24 bg-white">
            <div className="container mx-auto px-6 max-w-7xl">
                <div className="text-center mb-14 max-w-2xl mx-auto">
                    <h2 className="text-3xl md:text-5xl font-bold font-display tracking-tight text-ink mb-4">
                        Why OFPS
                    </h2>
                    <p className="text-ink-muted">
                        We combine statutory correctness, governed approvals and self-service so
                        payroll runs itself — and proves it did.
                    </p>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {REASONS.map((r, i) => (
                        <motion.div
                            key={r.num}
                            initial={{ opacity: 0, y: 24 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: i * 0.1 }}
                            className="rounded-2xl border border-hairline bg-white p-7 shadow-card hover:shadow-card-hover transition-shadow"
                        >
                            <p className="text-3xl font-bold font-display text-primary-border mb-4">{r.num}</p>
                            <h3 className="text-lg font-bold font-display text-ink mb-2.5">{r.title}</h3>
                            <p className="text-sm text-ink-muted leading-relaxed">{r.desc}</p>
                        </motion.div>
                    ))}
                </div>

                {/* Explore banner, like the reference's capability-deck strip */}
                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ duration: 0.5 }}
                    className="mt-10 rounded-2xl border border-primary-border bg-primary-light px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4"
                >
                    <div>
                        <p className="font-bold font-display text-ink">Want to explore more?</p>
                        <p className="text-sm text-ink-muted">
                            See the full payroll workflow in a guided walkthrough.
                        </p>
                    </div>
                    <Link to="/book-demo">
                        <Button className="bg-brand-blue hover:bg-brand-blue-strong text-white font-semibold shrink-0">
                            Book a walkthrough
                            <ArrowRight className="w-4 h-4 ml-2" />
                        </Button>
                    </Link>
                </motion.div>
            </div>
        </section>
    );
}
