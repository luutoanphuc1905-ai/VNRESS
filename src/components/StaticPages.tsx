import { useState } from 'react';
import { ChevronDown, Mail, ShieldAlert, Wrench } from 'lucide-react';
import type { FaqItem, PolicyPage } from '../types/vnress.ts';
import { apiRequest } from '../lib/api.ts';
import type { AppRoute } from './Layout.tsx';

export function FaqPage({ faqs }: { faqs: FaqItem[] }) {
  const [openId, setOpenId] = useState<string>(faqs[0]?.id || '');
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Câu hỏi thường gặp</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Nội dung được quản lý trực tiếp từ hệ thống CMS trong trang Quản trị.
        </p>
      </div>
      <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {faqs.map((faq) => {
          const isOpen = openId === faq.id;
          return (
            <div key={faq.id}>
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? '' : faq.id)}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
              >
                <div>
                  <p className="text-xs text-teal-600 dark:text-teal-400 mb-0.5">{faq.category}</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-white">{faq.question}</p>
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="px-5 pb-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {faq.answer}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ContactPage({ contactEmail }: { contactEmail: string }) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, subject, message }),
      });
      setFeedback({ type: 'ok', text: res.message });
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setFeedback({ type: 'err', text: err instanceof Error ? err.message : 'Không gửi được liên hệ.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Liên hệ hỗ trợ</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 flex items-center gap-1.5">
          <Mail className="w-4 h-4" />
          <span>{contactEmail}</span>
        </p>
      </div>
      <form
        onSubmit={handleSubmit}
        className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 space-y-4"
      >
        <div className="grid sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-200">Họ và tên</span>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
            />
          </label>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium text-slate-700 dark:text-slate-200">Email</span>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
            />
          </label>
        </div>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-slate-700 dark:text-slate-200">Chủ đề</span>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Ví dụ: Hỗ trợ đơn hàng, góp ý công cụ mới..."
            className="w-full h-10 px-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
          />
        </label>
        <label className="block space-y-1.5 text-sm">
          <span className="font-medium text-slate-700 dark:text-slate-200">Nội dung</span>
          <textarea
            required
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="w-full p-3 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:border-teal-500 focus:outline-none"
          />
        </label>
        {feedback && (
          <p className={`text-sm ${feedback.type === 'ok' ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'}`}>
            {feedback.text}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-sm font-medium cursor-pointer"
        >
          {submitting ? 'Đang gửi...' : 'Gửi yêu cầu liên hệ'}
        </button>
      </form>
    </div>
  );
}

export function PolicyView({ policy }: { policy: PolicyPage }) {
  return (
    <article className="max-w-3xl rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">{policy.title}</h1>
        <p className="text-xs text-slate-500 mt-1">Cập nhật gần nhất: {policy.updatedAt}</p>
      </div>
      <div className="space-y-5">
        {policy.sections.map((sec) => (
          <section key={sec.heading} className="space-y-1.5">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">{sec.heading}</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{sec.content}</p>
          </section>
        ))}
      </div>
    </article>
  );
}

export function StatusPage({
  code,
  title,
  message,
  onNavigate,
}: {
  code: '404' | '403' | '500' | 'MAINT';
  title: string;
  message: string;
  onNavigate?: (r: AppRoute) => void;
}) {
  return (
    <div className="py-20 text-center max-w-md mx-auto space-y-4">
      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center mx-auto">
        {code === '403' ? <ShieldAlert className="w-6 h-6" /> : <Wrench className="w-6 h-6" />}
      </div>
      <p className="font-mono text-xs text-slate-500">{code}</p>
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{title}</h1>
      <p className="text-sm text-slate-600 dark:text-slate-400">{message}</p>
      {onNavigate && (
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium cursor-pointer"
        >
          Về trang tổng quan
        </button>
      )}
    </div>
  );
}
