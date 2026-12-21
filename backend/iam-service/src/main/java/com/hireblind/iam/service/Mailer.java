package com.hireblind.iam.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Sends plain-text email. Sending happens on a background thread and never fails the request
 * that triggered it: an invitation or a password reset must not depend on the mail server
 * answering quickly.
 *
 * <p>While no mail host is configured nothing is sent; the message is logged instead, so the
 * rest of the system behaves the same with or without email.
 */
@Service
public class Mailer {

    private static final Logger log = LoggerFactory.getLogger(Mailer.class);

    private final JavaMailSender sender;
    private final boolean enabled;
    private final String from;
    private final ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
        Thread thread = new Thread(runnable, "mailer");
        thread.setDaemon(true);
        return thread;
    });

    public Mailer(ObjectProvider<JavaMailSender> sender,
                  @Value("${spring.mail.host:}") String host,
                  @Value("${app.mail.from}") String from) {
        this.sender = sender.getIfAvailable();
        this.enabled = this.sender != null && host != null && !host.isBlank();
        this.from = from;
        log.info("Outgoing email is {}", enabled ? "enabled via " + host : "disabled (no mail host configured)");
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void send(String to, String subject, String body) {
        if (!enabled) {
            log.info("Email not sent because mail is not configured: to={} subject=\"{}\"", mask(to), subject);
            return;
        }
        executor.execute(() -> {
            try {
                SimpleMailMessage message = new SimpleMailMessage();
                message.setFrom(from);
                message.setTo(to);
                message.setSubject(subject);
                message.setText(body);
                sender.send(message);
                log.info("Email sent: to={} subject=\"{}\"", mask(to), subject);
            } catch (Exception e) {
                log.error("Email could not be sent: to={} subject=\"{}\": {}", mask(to), subject, e.getMessage());
            }
        });
    }

    /** Addresses are personal data, so logs only carry enough to recognise one. */
    static String mask(String email) {
        if (email == null) return "";
        int at = email.indexOf('@');
        return at <= 0 ? "***" : email.charAt(0) + "***" + email.substring(at);
    }
}
