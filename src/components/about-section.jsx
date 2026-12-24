import { motion } from "framer-motion";
import { CheckCircle2, CalendarRange, Users } from "lucide-react";

const HIGHLIGHTS = [
    "PF, ESI, PT & TDS built in",
    "HR preview, manager approval",
    "Locked runs are immutable",
    "Employee self-service payslips",
];

const CYCLE_ROWS = [
    { day: "21st – 20th", what: "Attendance synced from HRMS (Excel fallback)" },
    { day: "Cycle close", what: "HR reviews attendance, locks the window" },
    { day: "Compute", what: "Earnings, LOP and statutory deductions derived" },
    { day: "Approve", what: "Department managers sign off, run locks" },
    { day: "Pay day", what: "Last working day — payslips, bank file, reports" },
];

export default function AboutSection() {
    return (
        <section id="about" className="py-24 bg-white relative overflow-hidden scroll-mt-16">
            <div className="container mx-auto px-6 relative z-10 max-w-7xl">
                <div className="text-center mb-14">
                    <p className="text-sm font-semibold uppercase tracking-[0.18em] text-brand-blue mb-3">
                        Who we are
                    </p>
                    <h2 className="text-3xl md:text-5xl font-bold font-display tracking-tight text-ink">
                        Meet <span className="text-brand-blue">OFPS</span>
                    </h2>
                </div>

                <div className="grid lg:grid-cols-2 gap-16 items-center">
                    <motion.div
                        initial={{ opacity: 0, x: -40 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6 }}
                    >
                        <p className="text-lg text-ink-muted leading-relaxed mb-6">
                            OFPS is Ory Folks&rsquo; payroll engine — built in-house, for our own
                            people. Every month it pulls attendance for the 21st-to-20th cycle,
                            computes earnings, loss of pay and Indian statutory deductions, and
                            routes the numbers through an HR preview and department-manager
                            approval before a single rupee moves.
                        </p>
                        <p className="text-lg text-ink-muted leading-relaxed mb-8">
                            Once approved, the run locks. Payslips, the NEFT bank file and the
                            PF / PT / TDS reports are generated from the same verified numbers —
                            no re-keying, no spreadsheet drift, no surprises on pay day.
                        </p>
                        <div className="grid sm:grid-cols-2 gap-3">
                            {HIGHLIGHTS.map((item) => (
                                <div key={item} className="flex items-center gap-2.5 text-ink">
                                    <CheckCircle2 className="w-5 h-5 text-brand-blue shrink-0" />
                                    <span className="text-sm font-medium">{item}</span>
                                </div>
                            ))}
                        </div>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, scale: 0.95 }}
                        whileInView={{ opacity: 1, scale: 1 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.6 }}
                        className="relative"
                    >
                        <div className="rounded-2xl border border-hairline bg-surface-page p-8 shadow-card">
                            <div className="flex items-center gap-3 mb-6">
                                <div className="h-11 w-11 rounded-xl bg-primary-light flex items-center justify-center">
                                    <CalendarRange className="w-5 h-5 text-brand-blue" />
                                </div>
                                <div>
                                    <p className="font-bold font-display text-ink">One pay cycle</p>
                                    <p className="text-sm text-ink-muted">
                                        21st of last month → 20th of this month
                                    </p>
                                </div>
                            </div>
                            <div className="space-y-3">
                                {CYCLE_ROWS.map((row) => (
                                    <div
                                        key={row.day}
                                        className="flex items-start gap-4 rounded-xl bg-white border border-hairline px-4 py-3"
                                    >
                                        <span className="text-xs font-bold text-brand-blue-strong uppercase tracking-wide w-24 shrink-0 pt-0.5">
                                            {row.day}
                                        </span>
                                        <span className="text-sm text-ink-muted">{row.what}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-6 flex items-center gap-2 text-sm text-ink-muted">
                                <Users className="w-4 h-4 text-brand-amber" />
                                Serving Admin, HR, Managers and every Employee at Ory Folks.
                            </div>
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
