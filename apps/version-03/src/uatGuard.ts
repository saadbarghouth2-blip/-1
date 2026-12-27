// This file exists only in the isolated UAT worktree.
if (import.meta.env.VITE_RIQ_UAT === 'true') {
  if (import.meta.env.VITE_SUPABASE_URL !== 'https://your-project.supabase.co') throw new Error('UAT backend guard failed');
  const original = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.href);
    if ((url.hostname.endsWith('.supabase.co') && url.hostname !== 'mahxdvpqooetxendgemq.supabase.co') || url.hostname === 'api.emailjs.com') {
      return Promise.reject(new Error('Production access is blocked in isolated UAT'));
    }
    return original(input, init);
  };
  const badge = document.createElement('aside');
  badge.textContent = 'بيئة اختبار فقط — لا توجد طلبات أو مدفوعات حقيقية';
  badge.style.cssText = 'position:fixed;bottom:0;left:0;right:0;z-index:2147483647;background:#fef3c7;color:#78350f;text-align:center;font:bold 13px Tahoma;padding:8px;pointer-events:none';
  document.body.append(badge);
}
