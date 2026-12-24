import { useState } from "react";
import Navbar from "@/components/navbar";
import Footer from "@/components/footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
    Mail,
    MessageSquare,
    Globe,
    Send,
    CheckCircle2,
    Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const formSchema = z.object({
    name: z.string().min(2, "Name must be at least 2 characters"),
    email: z.string().email("Invalid email address"),
    subject: z.string().min(5, "Subject must be at least 5 characters"),
    message: z.string().min(10, "Message must be at least 10 characters"),
});

export default function Support() {
    const [isSubmitted, setIsSubmitted] = useState(false);

    const form = useForm({
        resolver: zodResolver(formSchema),
        defaultValues: {
            name: "",
            email: "",
            subject: "",
            message: "",
        },
    });

    function onSubmit() {
        // TODO: Wire this form to backend API endpoint
        setIsSubmitted(true);
        setTimeout(() => setIsSubmitted(false), 5000);
        form.reset();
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
                        <div className="grid lg:grid-cols-2 gap-16 items-start">

                            {/* Left Column: Info */}
                            <motion.div
                                initial={{ opacity: 0, x: -30 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.6 }}
                            >
                                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary-light border border-primary-border text-brand-blue text-sm font-medium mb-6">
                                    <Sparkles className="w-4 h-4" />
                                    <span>We're here to help</span>
                                </div>

                                <h1 className="text-4xl md:text-6xl font-bold font-display text-ink mb-6 leading-tight">
                                    Get in <span className="text-brand-blue">touch</span>
                                </h1>

                                <p className="text-xl text-ink-muted mb-12 leading-relaxed max-w-lg">
                                    Have a question about a payslip, a statutory figure or the run
                                    workflow? The OFPS support team is ready to help.
                                </p>

                                <div className="space-y-8">
                                    <div className="flex gap-6 items-start group">
                                        <div className="h-12 w-12 rounded-2xl bg-primary-light flex items-center justify-center text-brand-blue group-hover:bg-brand-blue group-hover:text-white transition-all duration-300">
                                            <Mail className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h3 className="text-ink font-bold mb-1">Email Us</h3>
                                            <p className="text-ink-muted">support@oryfolks.com</p>
                                        </div>
                                    </div>

                                    <div className="flex gap-6 items-start group">
                                        <div className="h-12 w-12 rounded-2xl bg-primary-light flex items-center justify-center text-brand-blue group-hover:bg-brand-blue group-hover:text-white transition-all duration-300">
                                            <MessageSquare className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h3 className="text-ink font-bold mb-1">Live Chat</h3>
                                            <p className="text-ink-muted">Available Mon-Fri, 9am - 6pm</p>
                                        </div>
                                    </div>

                                    <div className="flex gap-6 items-start group">
                                        <div className="h-12 w-12 rounded-2xl bg-primary-light flex items-center justify-center text-brand-blue group-hover:bg-brand-blue group-hover:text-white transition-all duration-300">
                                            <Globe className="w-6 h-6" />
                                        </div>
                                        <div>
                                            <h3 className="text-ink font-bold mb-1">Global HQ</h3>
                                            <p className="text-ink-muted">India</p>
                                        </div>
                                    </div>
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
                                                                <FormLabel className="text-ink">Name</FormLabel>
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
                                                                <FormLabel className="text-ink">Email</FormLabel>
                                                                <FormControl>
                                                                    <Input placeholder="john@example.com" className="rounded-xl h-12" {...field} />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                    <FormField
                                                        control={form.control}
                                                        name="subject"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-ink">Subject</FormLabel>
                                                                <FormControl>
                                                                    <Input placeholder="How can we help?" className="rounded-xl h-12" {...field} />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                    <FormField
                                                        control={form.control}
                                                        name="message"
                                                        render={({ field }) => (
                                                            <FormItem>
                                                                <FormLabel className="text-ink">Message</FormLabel>
                                                                <FormControl>
                                                                    <Textarea
                                                                        placeholder="Tell us more about your request..."
                                                                        className="rounded-xl min-h-[150px] resize-none"
                                                                        {...field}
                                                                    />
                                                                </FormControl>
                                                                <FormMessage />
                                                            </FormItem>
                                                        )}
                                                    />
                                                    <Button type="submit" size="lg" className="w-full h-14 rounded-xl bg-sidebar hover:bg-sidebar-hover text-white font-bold transition-all">
                                                        Send Message <Send className="ml-2 w-4 h-4" />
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
                                            <h2 className="text-2xl font-bold font-display text-ink mb-4">Message Sent!</h2>
                                            <p className="text-ink-muted">Thank you for reaching out. Our team will get back to you within 24 hours.</p>
                                            <Button
                                                variant="outline"
                                                className="mt-8 border-hairline text-ink hover:bg-surface-sunken"
                                                onClick={() => setIsSubmitted(false)}
                                            >
                                                Send another message
                                            </Button>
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
