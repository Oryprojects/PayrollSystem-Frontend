import { useState } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
    Form,
    FormControl,
    FormField,
    FormItem,
    FormLabel,
    FormMessage
} from "@/components/ui/form";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Calendar,
    Clock,
    Video,
    CheckCircle2,
    Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const formSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email address"),
    company: z.string().min(2, "Company name is required"),
    teamSize: z.string().min(1, "Please select your team size"),
});

export default function BookDemo() {
    const [isSubmitted, setIsSubmitted] = useState(false);

    const form = useForm({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: "",
            email: "",
            company: "",
            teamSize: "",
        },
    });

    function onSubmit() {
        // TODO: Wire this form to backend API endpoint
        setIsSubmitted(true);
    }

    return (
        <div className="min-h-screen bg-surface-page flex flex-col">
            <Navbar />

            <main className="flex-grow pt-32 pb-24 relative overflow-hidden">
                {/* Soft brand decor */}
                <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-brand-blue/5 rounded-full blur-[120px] pointer-events-none" />
                <div className="absolute bottom-0 left-1/4 w-[500px] h-[500px] bg-brand-amber/5 rounded-full blur-[120px] pointer-events-none" />

                <div className="container mx-auto px-6 relative z-10">
                    <div className="max-w-5xl mx-auto">
                        <div className="grid lg:grid-cols-2 gap-16 items-center">

                            {/* Left Column: Info */}
                            <motion.div
                                initial={{ opacity: 0, x: -30 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.6 }}
                            >
                                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-light border border-primary-border text-brand-blue text-sm font-medium mb-6">
                                    <Sparkles className="w-4 h-4" />
                                    <span>See the system in action</span>
                                </div>

                                <h1 className="text-4xl md:text-6xl font-bold font-display text-ink mb-6 leading-tight">
                                    Schedule a <span className="text-brand-blue">Live Demo</span>
                                </h1>

                                <p className="text-xl text-ink-muted mb-12 leading-relaxed">
                                    Join one of our product experts for a personalized walkthrough
                                    of the Ory Folks Payroll System — from attendance sync to the
                                    locked, audit-ready pay run.
                                </p>

                                <div className="space-y-6">
                                    {[
                                        { icon: Calendar, text: "Personalized 30-minute session" },
                                        { icon: Video, text: "Live product walkthrough" },
                                        { icon: Clock, text: "Flexible scheduling options" }
                                    ].map((item, i) => (
                                        <div key={i} className="flex items-center gap-4 text-ink">
                                            <div className="h-10 w-10 rounded-xl bg-primary-light flex items-center justify-center text-brand-blue">
                                                <item.icon className="w-5 h-5" />
                                            </div>
                                            <span className="font-medium">{item.text}</span>
                                        </div>
                                    ))}
                                </div>
                            </motion.div>

                            {/* Right Column: Form */}
                            <motion.div
                                initial={{ opacity: 0, y: 30 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: 0.6, delay: 0.2 }}
                                className="bg-white border border-hairline rounded-3xl p-8 md:p-12 shadow-card relative"
                            >
                                <AnimatePresence mode="wait">
                                    {!isSubmitted ? (
                                        <motion.div
                                            key="form"
                                            initial={{ opacity: 0 }}
                                            animate={{ opacity: 1 }}
                                            exit={{ opacity: 0 }}
                                        >
                                            <Form {...form}>
                                                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                                                    <FormField
                                                        control={form.control}
                                                        name="name"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-ink">Full Name</FormLabel>
                                                                <FormControl>
                                                                    <Input placeholder="John Doe" className="rounded-xl h-12" {...field} />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                    <FormField
                                                        control={form.control}
                                                        name="email"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-ink">Work Email</FormLabel>
                                                                <FormControl>
                                                                    <Input placeholder="john@company.com" className="rounded-xl h-12" {...field} />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                    <FormField
                                                        control={form.control}
                                                        name="company"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-ink">Company Name</FormLabel>
                                                                <FormControl>
                                                                    <Input placeholder="Tech Corp" className="rounded-xl h-12" {...field} />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                    <FormField
                                                        control={form.control}
                                                        name="teamSize"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-ink">Team Size</FormLabel>
                                                                <Select onValueChange={field.onChange} defaultValue={field.value}>
                                                                    <FormControl>
                                                                        <SelectTrigger className="rounded-xl h-12 w-full">
                                                                            <SelectValue placeholder="Select employees count" />
                                                                        </SelectTrigger>
                                                                    </FormControl>
                                                                    <SelectContent>
                                                                        <SelectItem value="1-50">1-50 employees</SelectItem>
                                                                        <SelectItem value="51-200">51-200 employees</SelectItem>
                                                                        <SelectItem value="201-500">201-500 employees</SelectItem>
                                                                        <SelectItem value="500+">500+ employees</SelectItem>
                                                                    </SelectContent>
                                                                </Select>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                    <Button type="submit" size="lg" className="w-full h-14 rounded-xl bg-sidebar hover:bg-sidebar-hover text-white font-bold transition-all">
                                                        Request Demo
                                                    </Button>
                                                </form>
                                            </Form>
                                        </motion.div>
                                    ) : (
                                        <motion.div
                                            key="success"
                                            initial={{ opacity: 0, scale: 0.9 }}
                                            animate={{ opacity: 1, scale: 1 }}
                                            className="text-center py-20"
                                        >
                                            <div className="h-20 w-20 bg-success-light rounded-full flex items-center justify-center mx-auto mb-6">
                                                <CheckCircle2 className="h-10 w-10 text-success" />
                                            </div>
                                            <h2 className="text-2xl font-bold font-display text-ink mb-4">Demo Requested!</h2>
                                            <p className="text-ink-muted">One of our product specialists will contact you shortly to schedule your session.</p>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </motion.div>
                        </div>
                    </div>
                </div>
            </main>

            <Footer />
        </div>
    );
}
