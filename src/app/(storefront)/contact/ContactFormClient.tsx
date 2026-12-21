'use client';

import Link from 'next/link';
import { useState } from 'react';

function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export default function ContactFormClient() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [ticketRef, setTicketRef] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setTicketRef('');
    const cleanPhone = normalizePhone(phone);
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          phone: cleanPhone,
          email: email.trim(),
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not send message');
      }
      const refId =
        typeof data.referenceId === 'string' && data.referenceId
          ? data.referenceId
          : data.id
          ? `ALN-GRV-${data.id}`
          : '';
      setTicketRef(refId);
      setSuccessMsg(
        data.message || 'Thank you for contacting ALNOOR. Our Kolkata team will reply shortly.'
      );
      setName('');
      setPhone('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send message');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="surface-card" style={{ display: 'grid', gap: '16px' }}>
      <h2 className="font-display" style={{ fontSize: '28px', color: 'var(--color-maroon)' }}>
        Send Us a Message
      </h2>

      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {successMsg && (
        <div className="alert alert-success" role="status" style={{ display: 'grid', gap: '4px' }}>
          <span>{successMsg}</span>
          {ticketRef && (
            <strong>Reference ID: {ticketRef}</strong>
          )}
        </div>
      )}

      <div className="form-group">
        <label className="form-label" htmlFor="contact-name">Full Name *</label>
        <input
          id="contact-name"
          type="text"
          required
          className="form-input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
        />
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
        <div className="form-group">
          <label className="form-label" htmlFor="contact-phone">Mobile Number *</label>
          <input
            id="contact-phone"
            type="tel"
            required
            className="form-input"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="10-digit Indian mobile"
          />
        </div>
        <div className="form-group">
          <label className="form-label" htmlFor="contact-email">Email (Optional)</label>
          <input
            id="contact-email"
            type="email"
            className="form-input"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.in"
          />
        </div>
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="contact-subject">Subject *</label>
        <input
          id="contact-subject"
          type="text"
          required
          className="form-input"
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Order inquiry, sizing help, or styling question"
        />
      </div>

      <div className="form-group">
        <label className="form-label" htmlFor="contact-message">Message *</label>
        <textarea
          id="contact-message"
          required
          className="form-textarea"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Share your Order Number (if applicable) and how we can assist..."
        />
      </div>

      <p style={{ fontSize: '12px', color: 'var(--color-muted)', lineHeight: 1.5 }}>
        Under India&apos;s DPDP Act, 2023 and Consumer Protection (E-Commerce) Rules, 2020, your
        contact details are processed solely to acknowledge and resolve this inquiry or grievance.{' '}
        <Link
          href="/privacy"
          style={{ color: 'var(--color-maroon)', textDecoration: 'underline' }}
        >
          Read Privacy Policy
        </Link>
      </p>

      <div>
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? 'Sending...' : 'Send Message'}
        </button>
      </div>
    </form>
  );
}
