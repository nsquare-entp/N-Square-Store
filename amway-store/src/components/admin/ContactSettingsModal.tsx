'use client';

import React, { useState, useEffect } from 'react';
import { Settings, X, MessageSquare, Camera, Check, PlaySquare } from 'lucide-react';

function LinkedinIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45a1.6 1.6 0 1 0 1.6 1.6 1.6 1.6 0 0 0-1.6-1.6Z" />
    </svg>
  );
}
import { adminFetch } from '../../utils/adminFetch';
import { ContactSettings } from '../../services/contactService';
import { safeLocalStorage } from '../../utils/safeStorage';
import { dialog } from '../../store/useDialogStore';

interface ContactSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: (settings: ContactSettings) => void;
}

export default function ContactSettingsModal({ isOpen, onClose, onSaved }: ContactSettingsModalProps) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState<ContactSettings>({
    storeName: 'N-Square Store',
    tagline: 'Authorized Amway Direct Selling Partner • Evidence-Based Wellness',
    whatsappNumber: '917093859526',
    whatsappDisplayText: '+91 7093859526',
    instagramUrl: 'https://www.instagram.com/n_square_official/',
    instagramHandle: '@n_square_official',
    linkedinUrl: 'https://www.linkedin.com/company/n-square-official/',
    linkedinHandle: 'N-Square Official',
    youtubeUrl: 'https://www.youtube.com/@N_Square_Official',
    youtubeHandle: '@N_Square_Official',
    supportPhone: '+91 7093859526',
    supportEmail: 'entp.nsquare@gmail.com',
    officeAddress: 'Authorized Amway Direct Seller Regional Fulfillment, Bengaluru, Karnataka, India',
    supportHours: 'Monday – Sunday: 9:00 AM – 9:00 PM IST',
    welcomeMessage: 'Have questions about authentic Amway nutrition, wellness, beauty, or personal care essentials? Connect with our dedicated team across any of our official channels.',
  });

  useEffect(() => {
    if (isOpen) {
      // 1. Immediately prefill from safe local storage if cached
      const cached = safeLocalStorage.getItem('nsquare_contact_settings');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          setFormData((prev) => ({ ...prev, ...parsed }));
        } catch {}
      }

      // 2. Fetch fresh from server
      setLoading(true);
      fetch('/api/contact', { cache: 'no-store' })
        .then((res) => res.json())
        .then((data) => {
          if (data && data.contact) {
            setFormData((prev) => ({ ...prev, ...data.contact }));
            safeLocalStorage.setItem('nsquare_contact_settings', JSON.stringify(data.contact));
          }
        })
        .catch((err) => console.error('Failed to load contact settings:', err))
        .finally(() => setLoading(false));
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await adminFetch('/api/contact', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        // Cache to safe browser storage
        safeLocalStorage.setItem('nsquare_contact_settings', JSON.stringify(data.contact));

        // Dispatch in-window event for instant reactive UI update
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('nsquare_contact_updated', { detail: data.contact }));
          try {
            const bc = new BroadcastChannel('nsquare_updates');
            bc.postMessage({ type: 'contact_updated', contact: data.contact });
            bc.close();
          } catch {}
        }

        if (onSaved) onSaved(data.contact);
        await dialog.success('Store contact settings updated successfully across the application!', 'Settings Saved');
        onClose();
      } else {
        await dialog.error(data.error || 'Failed to save contact settings.', 'Save Failed');
      }
    } catch (err: any) {
      await dialog.error('Network error while saving: ' + err.message, 'Network Error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-sm animate-fadeInOverlay overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-teal-900 to-emerald-900 text-white px-6 py-4 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Settings className="w-6 h-6 text-teal-300 shrink-0" />
            <div>
              <h3 className="font-black text-sm sm:text-base">Edit Store Contact &amp; Social Channels</h3>
              <p className="text-xs text-teal-200">
                Update dynamic phone numbers, WhatsApp, YouTube, Instagram, LinkedIn, and operating hours across the storefront.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body Form */}
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs">Loading contact settings...</div>
        ) : (
          <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 text-xs">
            {/* Store Branding */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-100">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Store Name</label>
                <input
                  type="text"
                  value={formData.storeName}
                  onChange={(e) => setFormData({ ...formData, storeName: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-teal-600 focus:bg-white"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Store Tagline</label>
                <input
                  type="text"
                  value={formData.tagline}
                  onChange={(e) => setFormData({ ...formData, tagline: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-teal-600 focus:bg-white"
                  required
                />
              </div>
            </div>

            {/* WhatsApp Settings */}
            <div className="bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200/80 space-y-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-900 flex items-center gap-1.5">
                <MessageSquare className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>WhatsApp Consultant Settings</span>
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    WhatsApp Number (International format without + or spaces)
                  </label>
                  <input
                    type="text"
                    value={formData.whatsappNumber}
                    onChange={(e) => setFormData({ ...formData, whatsappNumber: e.target.value })}
                    placeholder="e.g. 917093859526"
                    className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-mono font-bold focus:outline-emerald-600"
                    required
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">WhatsApp Display Number</label>
                  <input
                    type="text"
                    value={formData.whatsappDisplayText}
                    onChange={(e) => setFormData({ ...formData, whatsappDisplayText: e.target.value })}
                    placeholder="e.g. +91 7093859526"
                    className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-xl text-xs font-bold focus:outline-emerald-600"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Social Channels: YouTube, Instagram & LinkedIn */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* YouTube Channel */}
              <div className="bg-red-50/60 p-3.5 rounded-2xl border border-red-200/80 space-y-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-red-900 flex items-center gap-1.5">
                  <PlaySquare className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  <span>YouTube Channel</span>
                </span>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-0.5">Channel URL</label>
                  <input
                    type="url"
                    value={formData.youtubeUrl || ''}
                    onChange={(e) => setFormData({ ...formData, youtubeUrl: e.target.value })}
                    placeholder="https://www.youtube.com/@N_Square_Official"
                    className="w-full px-2.5 py-1.5 bg-white border border-red-200 rounded-lg text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-0.5">Channel Handle</label>
                  <input
                    type="text"
                    value={formData.youtubeHandle || ''}
                    onChange={(e) => setFormData({ ...formData, youtubeHandle: e.target.value })}
                    placeholder="@N_Square_Official"
                    className="w-full px-2.5 py-1.5 bg-white border border-red-200 rounded-lg text-xs font-mono"
                    required
                  />
                </div>
              </div>

              {/* Instagram Channel */}
              <div className="bg-purple-50/60 p-3.5 rounded-2xl border border-purple-200/80 space-y-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-purple-900 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                  <span>Instagram Channel</span>
                </span>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-0.5">Profile URL</label>
                  <input
                    type="url"
                    value={formData.instagramUrl}
                    onChange={(e) => setFormData({ ...formData, instagramUrl: e.target.value })}
                    placeholder="https://www.instagram.com/n_square_official/"
                    className="w-full px-2.5 py-1.5 bg-white border border-purple-200 rounded-lg text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-0.5">Handle Display</label>
                  <input
                    type="text"
                    value={formData.instagramHandle}
                    onChange={(e) => setFormData({ ...formData, instagramHandle: e.target.value })}
                    placeholder="@n_square_official"
                    className="w-full px-2.5 py-1.5 bg-white border border-purple-200 rounded-lg text-xs font-mono"
                    required
                  />
                </div>
              </div>

              {/* LinkedIn Channel */}
              <div className="bg-blue-50/60 p-3.5 rounded-2xl border border-blue-200/80 space-y-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
                  <LinkedinIcon className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>LinkedIn Channel</span>
                </span>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Company Page URL</label>
                  <input
                    type="url"
                    value={formData.linkedinUrl}
                    onChange={(e) => setFormData({ ...formData, linkedinUrl: e.target.value })}
                    placeholder="https://www.linkedin.com/company/n-square-official/"
                    className="w-full px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-0.5">Company Display Name</label>
                  <input
                    type="text"
                    value={formData.linkedinHandle}
                    onChange={(e) => setFormData({ ...formData, linkedinHandle: e.target.value })}
                    placeholder="N-Square Official"
                    className="w-full px-2.5 py-1.5 bg-white border border-blue-200 rounded-lg text-xs"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Direct Phone & Email */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Helpline Phone Number</label>
                <input
                  type="text"
                  value={formData.supportPhone}
                  onChange={(e) => setFormData({ ...formData, supportPhone: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-teal-600 focus:bg-white"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Helpdesk Support Email</label>
                <input
                  type="email"
                  value={formData.supportEmail}
                  onChange={(e) => setFormData({ ...formData, supportEmail: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-teal-600 focus:bg-white"
                  required
                />
              </div>
            </div>

            {/* Operating Hours & Fulfillment Address */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Operating Hours</label>
                <input
                  type="text"
                  value={formData.supportHours}
                  onChange={(e) => setFormData({ ...formData, supportHours: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-teal-600 focus:bg-white"
                  required
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Regional Fulfillment Address</label>
                <input
                  type="text"
                  value={formData.officeAddress}
                  onChange={(e) => setFormData({ ...formData, officeAddress: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold focus:outline-teal-600 focus:bg-white"
                  required
                />
              </div>
            </div>

            {/* Welcome Message */}
            <div>
              <label className="block font-bold text-slate-700 mb-1">Customer Welcome / Help Message</label>
              <textarea
                value={formData.welcomeMessage}
                onChange={(e) => setFormData({ ...formData, welcomeMessage: e.target.value })}
                rows={2}
                className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-teal-600 focus:bg-white"
                required
              />
            </div>

            {/* Action Buttons */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl font-bold text-xs hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2 bg-gradient-to-r from-teal-700 to-emerald-700 hover:from-teal-800 hover:to-emerald-800 text-white rounded-xl font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
              >
                {saving ? (
                  'Saving...'
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Save Contact Settings</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
