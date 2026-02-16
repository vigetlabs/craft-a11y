(function () {
  'use strict';

  const container = document.getElementById('viget-a11y-container');
  if (!container) return;

  const entryId = container.dataset.entryId;
  const siteId = container.dataset.siteId;
  const btn = container.querySelector('.viget-a11y-check-btn');
  const statusEl = container.querySelector('.viget-a11y-status');

  btn.addEventListener('click', async function () {
    btn.disabled = true;
    statusEl.textContent = 'Fetching preview URL…';

    try {
      const response = await Craft.sendActionRequest(
        'POST',
        'viget-a11y-checker/check/preview-url',
        { data: { entryId, siteId } },
      );
      console.log('Preview URL response:', response.data);
      statusEl.textContent = 'Preview URL fetched. (Scan coming in Phase 2)';
    } catch (err) {
      console.error('Failed to fetch preview URL:', err);
      statusEl.textContent = 'Error fetching preview URL.';
    } finally {
      btn.disabled = false;
    }
  });
})();
