import React, { useEffect, useState } from 'react';
import { api } from '../../api/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Image as ImageIcon, Upload, Trash2, Eye, ShieldAlert } from 'lucide-react';

const HomepageCouponView = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [coupon, setCoupon] = useState(null);
  const [s3Ready, setS3Ready] = useState(true);
  const [title, setTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const canEdit = user?.role === 'admin';

  useEffect(() => {
    loadCoupon();
  }, []);

  const loadCoupon = async () => {
    setLoading(true);
    try {
      const res = await api.getHomepageCoupon();
      if (res.success) {
        setS3Ready(res.s3_configured !== false);
        const c = res.coupon || {};
        setCoupon(c);
        setTitle(c.title || '');
        setLinkUrl(c.link_url || '');
        setIsActive(c.is_active !== false);
        setPreview(c.image_url || '');
      }
    } catch (err) {
      showToast(err.message || 'Could not load coupon', 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleFile = (e) => {
    const next = e.target.files?.[0];
    if (!next) return;
    if (next.size > 5 * 1024 * 1024) {
      showToast('Image must be under 5 MB', 'error');
      return;
    }
    setFile(next);
    setPreview(URL.createObjectURL(next));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    if (!file && !coupon?.image_url) {
      showToast('Choose a coupon / offer image first', 'error');
      return;
    }
    setSaving(true);
    try {
      const form = new FormData();
      if (file) form.append('image', file);
      form.append('title', title);
      form.append('link_url', linkUrl);
      form.append('is_active', isActive ? '1' : '0');
      const res = await api.saveHomepageCoupon(form);
      showToast(res.message || 'Homepage coupon saved', 'success');
      setFile(null);
      await loadCoupon();
    } catch (err) {
      showToast(err.message || 'Failed to save coupon', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!canEdit) return;
    if (!window.confirm('Remove the homepage coupon image?')) return;
    setSaving(true);
    try {
      await api.removeHomepageCoupon();
      showToast('Coupon removed from homepage', 'success');
      setFile(null);
      setPreview('');
      await loadCoupon();
    } catch (err) {
      showToast(err.message || 'Failed to remove coupon', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!canEdit) {
    return (
      <div className="card" style={{ padding: '60px 20px', textAlign: 'center', maxWidth: 560, margin: '40px auto' }}>
        <div style={{ width: 64, height: 64, borderRadius: '50%', background: '#fee2e2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 16px' }}>
          <ShieldAlert size={36} />
        </div>
        <h2 style={{ fontSize: '1.3rem', fontWeight: 800 }}>Admin only</h2>
        <p style={{ color: '#64748b' }}>Only the admin can change the homepage coupon / offer image.</p>
      </div>
    );
  }

  return (
    <div>
      <div style={{ background: '#fff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 'clamp(16px, 3vw, 24px)', marginBottom: 18 }}>
        <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
          <ImageIcon size={18} color="var(--primary)" />
          <h3 style={{ fontSize: '1.15rem', color: 'var(--primary-dark)' }}>Homepage coupon / offer image</h3>
        </div>
        <p style={{ color: '#64748b', fontSize: '0.9rem', marginBottom: 16 }}>
          Upload one image. It will show only on the public home page (offer / discount coupon). JPG, PNG, WEBP or GIF. Max 5 MB.
        </p>
        {!s3Ready && (
          <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', color: '#9a3412', borderRadius: 8, padding: '10px 12px', marginBottom: 16, fontSize: '0.85rem' }}>
            S3 is not set on this server yet. Add AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION and AWS_S3_BUCKET in the live environment, then save again.
          </div>
        )}

        <form onSubmit={handleSave}>
          <div className="form-group">
            <label className="form-label">Coupon / offer image</label>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={handleFile} />
          </div>
          <div className="form-grid-2">
            <div className="form-group">
              <label className="form-label">Title (optional)</label>
              <input className="form-control" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Festival offer" />
            </div>
            <div className="form-group">
              <label className="form-label">Click link (optional)</label>
              <input className="form-control" value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} placeholder="https://... or #contact" />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, fontWeight: 600 }}>
            <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
            Show on homepage
          </label>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn btn-primary" type="submit" disabled={saving || loading}>
              <Upload size={16} />
              {saving ? 'Saving...' : 'Save coupon'}
            </button>
            {coupon?.image_url && (
              <button className="btn btn-outline" type="button" onClick={handleRemove} disabled={saving}>
                <Trash2 size={16} />
                Remove
              </button>
            )}
          </div>
        </form>
      </div>

      {preview && (
        <div style={{ background: '#fff', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 18 }}>
          <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
            <Eye size={16} />
            <h3 style={{ fontSize: '1.05rem' }}>Preview</h3>
          </div>
          <img src={preview} alt="Homepage coupon" style={{ width: '100%', maxWidth: 720, borderRadius: 12, border: '1px solid #e2e8f0' }} />
        </div>
      )}
    </div>
  );
};

export default HomepageCouponView;
