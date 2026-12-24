import React, { useState, useRef, useEffect } from 'react';
import api from '../../services/api'; // uses axios with JWT interceptor
import styles from './AIChatWidget.module.css';
import { formatTime } from '../../utils/dateTime';

const AIChatWidget = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [messages, setMessages] = useState([]);
    const [inputValue, setInputValue] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    
    const messagesEndRef = useRef(null);

    const suggestQuestions = [
        "💰 Why is my salary less this month?",
        "📅 My attendance this month",
        "📄 When is my next payslip?",
        "🧾 How much TDS this year?"
    ];

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        if (isOpen) {
            scrollToBottom();
        }
    }, [messages, isOpen, isLoading]);

    const handleSend = async (text = null) => {
        const messageText = text || inputValue;
        if (!messageText.trim() || isLoading) return;

        // Optimistically push user message
        const userMsg = {
            id: Date.now().toString(),
            role: 'user',
            text: messageText,
            timestamp: formatTime(new Date(), { hour: '2-digit', minute: '2-digit' })
        };
        
        let newHistory = [...messages, userMsg];
        if (newHistory.length > 10) newHistory = newHistory.slice(newHistory.length - 10);
        
        setMessages(newHistory);
        setInputValue('');
        setIsLoading(true);
        setError('');

        try {
            const response = await api.post('/ai/chat', { message: messageText });
            const aiMsg = {
                id: (Date.now() + 1).toString(),
                role: 'ai',
                text: response.data.reply,
                timestamp: formatTime(new Date(), { hour: '2-digit', minute: '2-digit' })
            };
            
            newHistory = [...newHistory, aiMsg];
            if (newHistory.length > 10) newHistory = newHistory.slice(newHistory.length - 10);
            setMessages(newHistory);
        } catch (err) {
            console.error('Chat AI Error:', err);
            setError("Sorry, I'm unable to answer right now. Please contact HR.");
        } finally {
            setIsLoading(false);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className={styles.widgetContainer}>
            {isOpen && (
                <div className={styles.chatPanel}>
                    {/* Header */}
                    <div className={styles.header}>
                        <div className={styles.headerTitle}>
                            <h3>🤖 OFPS Assistant</h3>
                            <span>Ask me about your salary & attendance</span>
                        </div>
                        <button className={styles.closeButton} onClick={() => setIsOpen(false)}>
                            <i className="material-icons">close</i>
                        </button>
                    </div>

                    {/* Error */}
                    {error && <div className={styles.errorBanner}>{error}</div>}

                    {/* Chat Body */}
                    <div className={styles.chatBody}>
                        {messages.length === 0 ? (
                            <div className={styles.suggestions}>
                                <div className={styles.suggestionHeader}>Quick Questions</div>
                                {suggestQuestions.map((q, idx) => (
                                    <button 
                                        key={idx} 
                                        className={styles.suggestionBtn}
                                        onClick={() => handleSend(q)}
                                    >
                                        {q}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            messages.map((msg) => (
                                <div key={msg.id} className={`${styles.messageWrapper} ${styles[msg.role]}`}>
                                    <div className={styles.message}>
                                        {msg.text}
                                    </div>
                                    <span className={styles.timestamp}>{msg.timestamp}</span>
                                </div>
                            ))
                        )}
                        
                        {isLoading && (
                            <div className={`${styles.messageWrapper} ${styles.ai}`}>
                                <div className={styles.message}>
                                    <div className={styles.typingIndicator}>
                                        <div className={styles.dot}></div>
                                        <div className={styles.dot}></div>
                                        <div className={styles.dot}></div>
                                    </div>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input */}
                    <div className={styles.inputArea}>
                        <input 
                            type="text" 
                            className={styles.inputField} 
                            placeholder="Ask about your salary, attendance..."
                            value={inputValue}
                            onChange={(e) => setInputValue(e.target.value)}
                            onKeyDown={handleKeyDown}
                            disabled={isLoading}
                        />
                        <button 
                            className={styles.sendBtn} 
                            onClick={() => handleSend()}
                            disabled={isLoading || !inputValue.trim()}
                        >
                            <i className="material-icons">send</i>
                        </button>
                    </div>
                </div>
            )}

            {!isOpen && (
                <button className={styles.fab} onClick={() => setIsOpen(true)}>
                    🤖
                </button>
            )}
        </div>
    );
};

export default AIChatWidget;
