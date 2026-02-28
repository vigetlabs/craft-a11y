(function () {
  'use strict';

  // --- State Machine ---
  const State = {
    IDLE: 'IDLE',
    FETCHING_URL: 'FETCHING_URL',
    LOADING_IFRAME: 'LOADING_IFRAME',
    INJECTING_AXE: 'INJECTING_AXE',
    RUNNING_AXE: 'RUNNING_AXE',
    COMPLETE: 'COMPLETE',
    ERROR: 'ERROR',
  };

  const ACTIONABLE_STATES = [State.IDLE, State.COMPLETE, State.ERROR];
  const IFRAME_TIMEOUT_MS = 30000;
  const AXE_SETTLE_DELAY_MS = 1000;
  const MAX_NODES_PER_RULE = 10;
  const MAX_HTML_LENGTH = 500;

  const IMPACT_ORDER = ['critical', 'serious', 'moderate', 'minor'];
  const IMPACT_LABELS = {
    critical: 'Critical',
    serious: 'Serious',
    moderate: 'Moderate',
    minor: 'Minor',
  };
  const IMPACT_COLORS = {
    critical: 'red',
    serious: 'orange',
    moderate: 'yellow',
    minor: 'blue',
  };

  // --- Initialization ---
  const container = document.getElementById('viget-a11y-container');
  if (!container) return;

  const entryId = container.dataset.entryId;
  const siteId = container.dataset.siteId;
  const draftId = container.dataset.draftId || null;

  let currentState = State.IDLE;
  let cachedAxeSource = null;
  let lastResults = null;
  let lastErrorMessage = null;
  let slideoutInstance = null;
  let slideoutContentEl = null;

  // --- DOM Helpers ---
  function getContainer() {
    return document.getElementById('viget-a11y-container');
  }

  function getBtn() {
    const c = getContainer();
    return c ? c.querySelector('.viget-a11y-check-btn') : null;
  }

  function getStatusEl() {
    const c = getContainer();
    return c ? c.querySelector('.viget-a11y-status') : null;
  }

  function getResultsEl() {
    const c = getContainer();
    return c ? c.querySelector('.viget-a11y-results') : null;
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (k === 'className') node.className = v;
        else if (k === 'textContent') node.textContent = v;
        else node.setAttribute(k, v);
      }
    }
    if (children) {
      for (const child of children) {
        if (typeof child === 'string') {
          node.appendChild(document.createTextNode(child));
        } else if (child) {
          node.appendChild(child);
        }
      }
    }
    return node;
  }

  /**
   * Build a Craft-native status-label badge.
   * Structure: <span class="status-label {color}"><span class="status"></span><span class="status-label-text">Text</span></span>
   */
  function buildStatusLabel(text, color) {
    return el('span', { className: 'status-label ' + color }, [
      el('span', { className: 'status' }),
      el('span', { className: 'status-label-text', textContent: text }),
    ]);
  }

  // --- State Transitions ---
  function setState(newState) {
    currentState = newState;
    updateSidebarUI();
  }

  function updateSidebarUI() {
    const btn = getBtn();
    const statusEl = getStatusEl();
    const resultsEl = getResultsEl();
    const containerEl = getContainer();
    if (!btn || !statusEl || !resultsEl) return;

    switch (currentState) {
      case State.IDLE:
        btn.disabled = false;
        btn.textContent = 'Check Accessibility';
        statusEl.replaceChildren();
        resultsEl.replaceChildren();
        if (containerEl) containerEl.removeAttribute('aria-busy');
        break;

      case State.FETCHING_URL:
      case State.LOADING_IFRAME:
      case State.INJECTING_AXE:
      case State.RUNNING_AXE:
        btn.disabled = true;
        btn.textContent = 'Checking\u2026';
        statusEl.replaceChildren(
          el('span', { className: 'flex' }, [
            el('span', { className: 'spinner small' }),
            'Checking accessibility\u2026',
          ])
        );
        resultsEl.replaceChildren();
        if (containerEl) containerEl.setAttribute('aria-busy', 'true');
        break;

      case State.COMPLETE:
        btn.disabled = false;
        btn.textContent = 'Re-check';
        renderSidebarResults(statusEl, resultsEl);
        if (containerEl) containerEl.removeAttribute('aria-busy');
        break;

      case State.ERROR:
        btn.disabled = false;
        btn.textContent = 'Try Again';
        statusEl.replaceChildren();
        renderErrorState(resultsEl);
        if (containerEl) containerEl.removeAttribute('aria-busy');
        break;
    }
  }

  // --- Error State ---
  function renderErrorState(resultsEl) {
    resultsEl.replaceChildren(
      el('div', { className: 'viget-a11y-summary viget-a11y-summary--error' }, [
        lastErrorMessage || 'An error occurred.',
      ])
    );
  }

  // --- Sidebar Results ---
  function renderSidebarResults(statusEl, resultsEl) {
    if (!lastResults) return;

    const { violations, passes } = lastResults;
    const violationCount = violations.length;

    resultsEl.replaceChildren();

    if (violationCount === 0) {
      statusEl.textContent = 'Check complete: No violations found';
      const summary = el('div', { className: 'viget-a11y-summary viget-a11y-summary--pass' }, [
        el('span', { className: 'viget-a11y-summary-icon', textContent: '\u2713' }),
        el('span', { textContent: 'No violations found' }),
      ]);
      resultsEl.appendChild(summary);
    } else {
      statusEl.textContent = 'Check complete: ' + violationCount + ' violation' + (violationCount !== 1 ? 's' : '') + ' found';

      const counts = {};
      for (const v of violations) {
        const impact = v.impact || 'moderate';
        counts[impact] = (counts[impact] || 0) + 1;
      }

      const summary = el('div', { className: 'viget-a11y-summary viget-a11y-summary--fail' });
      for (const impact of IMPACT_ORDER) {
        if (counts[impact]) {
          summary.appendChild(
            buildStatusLabel(counts[impact] + ' ' + IMPACT_LABELS[impact], IMPACT_COLORS[impact])
          );
        }
      }
      resultsEl.appendChild(summary);
    }

    if (passes > 0) {
      resultsEl.appendChild(
        el('div', { className: 'viget-a11y-pass-count' }, [
          passes + ' rule' + (passes !== 1 ? 's' : '') + ' passed',
        ])
      );
    }

    const viewLink = el('button', {
      type: 'button',
      className: 'viget-a11y-view-link btn small',
      'aria-haspopup': 'dialog',
    }, ['View Full Results']);
    viewLink.addEventListener('click', function () {
      openSlideout();
    });
    resultsEl.appendChild(viewLink);
  }

  // --- Slideout ---
  function openSlideout() {
    if (!lastResults) return;

    if (slideoutInstance) {
      slideoutInstance.open();
      return;
    }

    slideoutContentEl = buildSlideoutContent();
    const $content = $(slideoutContentEl);
    const triggerBtn = getBtn();

    slideoutInstance = new Craft.Slideout($content, {
      autoOpen: true,
      closeOnEsc: true,
      closeOnShadeClick: true,
    });

    if (triggerBtn) {
      slideoutInstance.on('close', function () {
        triggerBtn.focus();
      });
    }
  }

  function destroySlideout() {
    if (slideoutInstance) {
      slideoutInstance.close();
      slideoutInstance.destroy();
      slideoutInstance = null;
      slideoutContentEl = null;
    }
  }

  /**
   * Show a scanning overlay inside the slideout for in-place re-check.
   */
  function showSlideoutScanning() {
    if (!slideoutContentEl) return;
    slideoutContentEl.replaceChildren(
      el('div', { className: 'viget-a11y-slideout' }, [
        el('h2', { className: 'viget-a11y-slideout-title', textContent: 'Accessibility Check Results' }),
        el('div', { className: 'viget-a11y-slideout-scanning' }, [
          el('span', { className: 'spinner' }),
          el('span', { textContent: 'Re-checking accessibility\u2026' }),
        ]),
      ])
    );
  }

  /**
   * Rebuild slideout content in place after a re-check completes.
   */
  function refreshSlideoutContent() {
    if (!slideoutContentEl || !lastResults) return;
    const newContent = buildSlideoutInner();
    slideoutContentEl.replaceChildren(newContent);
  }

  function buildSlideoutContent() {
    const wrapper = document.createElement('div');
    wrapper.appendChild(buildSlideoutInner());
    return wrapper;
  }

  function buildSlideoutInner() {
    const { violations, passes } = lastResults;
    const wrapper = el('div', { className: 'viget-a11y-slideout' });

    // Header
    wrapper.appendChild(el('h2', { className: 'viget-a11y-slideout-title', textContent: 'Accessibility Check Results' }));

    // Summary bar
    const summaryBar = el('div', { className: 'viget-a11y-slideout-summary' });
    const violationCount = violations.length;
    summaryBar.appendChild(
      el('span', { className: violationCount > 0 ? 'viget-a11y-slideout-violations' : 'viget-a11y-slideout-pass' }, [
        violationCount + ' violation' + (violationCount !== 1 ? 's' : ''),
      ])
    );
    summaryBar.appendChild(el('span', { textContent: ', ' + passes + ' rule' + (passes !== 1 ? 's' : '') + ' passed' }));
    wrapper.appendChild(summaryBar);

    // Re-check button
    const recheckBtn = el('button', {
      type: 'button',
      className: 'btn small viget-a11y-recheck-btn',
    }, ['Re-check']);
    recheckBtn.addEventListener('click', function () {
      startScanFromSlideout();
    });
    wrapper.appendChild(recheckBtn);

    // Violations grouped by impact
    if (violationCount > 0) {
      const violationsSection = el('div', { className: 'viget-a11y-violations-section' });
      violationsSection.appendChild(el('h3', { textContent: 'Violations' }));

      const grouped = {};
      for (const v of violations) {
        const impact = v.impact || 'moderate';
        if (!grouped[impact]) grouped[impact] = [];
        grouped[impact].push(v);
      }

      for (const impact of IMPACT_ORDER) {
        if (!grouped[impact]) continue;
        const group = grouped[impact];

        const section = el('details', {
          className: 'viget-a11y-impact-group',
        });
        if (impact === 'critical' || impact === 'serious') {
          section.setAttribute('open', '');
        }

        const summaryEl = el('summary', { className: 'viget-a11y-impact-group-header' });
        summaryEl.appendChild(buildStatusLabel(IMPACT_LABELS[impact], IMPACT_COLORS[impact]));
        summaryEl.appendChild(el('span', { textContent: ' (' + group.length + ')' }));
        section.appendChild(summaryEl);

        const ruleList = el('div', { className: 'viget-a11y-rule-list' });

        for (const rule of group) {
          ruleList.appendChild(buildRuleCard(rule));
        }

        section.appendChild(ruleList);
        violationsSection.appendChild(section);
      }

      wrapper.appendChild(violationsSection);
    }

    return wrapper;
  }

  function buildRuleCard(rule) {
    const card = el('div', { className: 'viget-a11y-rule-card' });

    // Rule title
    const title = el('h4', { className: 'viget-a11y-rule-title' });
    title.textContent = rule.help || rule.id;
    card.appendChild(title);

    // Description
    if (rule.description) {
      const desc = el('p', { className: 'viget-a11y-rule-desc' });
      desc.textContent = rule.description;
      card.appendChild(desc);
    }

    // Help URL
    if (rule.helpUrl && rule.helpUrl.startsWith('https://')) {
      const link = el('a', {
        className: 'viget-a11y-rule-link',
        href: rule.helpUrl,
        target: '_blank',
        rel: 'noopener noreferrer',
      }, ['Learn more']);
      card.appendChild(link);
    }

    // Affected elements
    if (rule.nodes && rule.nodes.length > 0) {
      const nodeSection = el('div', { className: 'viget-a11y-nodes' });
      nodeSection.appendChild(el('strong', { textContent: 'Affected elements:' }));

      const displayNodes = rule.nodes.slice(0, MAX_NODES_PER_RULE);
      for (const node of displayNodes) {
        const nodeEl = el('div', { className: 'viget-a11y-node' });

        // HTML snippet wrapped in pre > code
        if (node.html) {
          const pre = el('pre');
          pre.style.margin = '0';
          const code = el('code', { className: 'viget-a11y-node-html' });
          code.textContent = node.html.length > MAX_HTML_LENGTH
            ? node.html.substring(0, MAX_HTML_LENGTH) + '\u2026'
            : node.html;
          pre.appendChild(code);
          nodeEl.appendChild(pre);
        }

        // CSS selector
        if (node.target && node.target.length > 0) {
          const selector = el('span', { className: 'viget-a11y-node-selector' });
          selector.textContent = node.target.join(' > ');
          nodeEl.appendChild(selector);
        }

        // Fix summary
        if (node.failureSummary) {
          const fix = el('p', { className: 'viget-a11y-node-fix' });
          fix.textContent = node.failureSummary;
          nodeEl.appendChild(fix);
        }

        nodeSection.appendChild(nodeEl);
      }

      if (rule.nodes.length > MAX_NODES_PER_RULE) {
        nodeSection.appendChild(
          el('p', { className: 'viget-a11y-nodes-more' }, [
            'and ' + (rule.nodes.length - MAX_NODES_PER_RULE) + ' more',
          ])
        );
      }

      card.appendChild(nodeSection);
    }

    return card;
  }

  // --- iframe Lifecycle ---
  function cleanupIframe(iframe, onLoad, onError) {
    if (!iframe) return;
    iframe.src = 'about:blank';
    if (onLoad) iframe.removeEventListener('load', onLoad);
    if (onError) iframe.removeEventListener('error', onError);
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  }

  // --- In-place Re-check from Slideout ---
  async function startScanFromSlideout() {
    if (!ACTIONABLE_STATES.includes(currentState)) return;

    lastResults = null;
    showSlideoutScanning();

    // Also update sidebar to show scanning state
    const btn = getBtn();
    const statusEl = getStatusEl();
    const resultsEl = getResultsEl();
    const containerEl = getContainer();
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Checking\u2026';
    }
    if (statusEl) {
      statusEl.replaceChildren(
        el('span', { className: 'flex' }, [
          el('span', { className: 'spinner small' }),
          'Checking accessibility\u2026',
        ])
      );
    }
    if (resultsEl) resultsEl.replaceChildren();
    if (containerEl) containerEl.setAttribute('aria-busy', 'true');

    currentState = State.FETCHING_URL;

    let iframe = null;
    let onLoad = null;
    let onError = null;

    try {
      const data = { entryId, siteId };
      if (draftId) data.draftId = draftId;

      const response = await Craft.sendActionRequest(
        'POST',
        'viget-a11y-checker/check/preview-url',
        { data },
      );

      const previewUrl = response.data.url;

      currentState = State.LOADING_IFRAME;

      iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      iframe.setAttribute('style', 'position:absolute;width:0;height:0;border:0;overflow:hidden;');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.setAttribute('tabindex', '-1');

      await new Promise(function (resolve, reject) {
        let timeoutId = null;

        onLoad = function () {
          clearTimeout(timeoutId);
          resolve();
        };

        onError = function () {
          clearTimeout(timeoutId);
          reject(new Error('LOAD_FAILED'));
        };

        timeoutId = setTimeout(function () {
          reject(new Error('TIMEOUT'));
        }, IFRAME_TIMEOUT_MS);

        iframe.addEventListener('load', onLoad);
        iframe.addEventListener('error', onError);
        document.body.appendChild(iframe);
        iframe.src = previewUrl;
      });

      await new Promise(function (resolve) {
        setTimeout(resolve, AXE_SETTLE_DELAY_MS);
      });

      if (!iframe.isConnected) {
        throw new Error('IFRAME_DISCONNECTED');
      }

      let contentDoc;
      try {
        contentDoc = iframe.contentDocument;
        if (!contentDoc) throw new Error();
      } catch (e) {
        throw new Error('CROSS_ORIGIN');
      }

      currentState = State.INJECTING_AXE;

      if (!cachedAxeSource) {
        const axeResponse = await fetch(vigetA11yAxeUrl);
        if (!axeResponse.ok) throw new Error('AXE_FETCH_FAILED');
        cachedAxeSource = await axeResponse.text();
      }

      const script = contentDoc.createElement('script');
      script.textContent = cachedAxeSource;
      contentDoc.head.appendChild(script);

      if (!iframe.contentWindow.axe) {
        throw new Error('AXE_INJECT_FAILED');
      }

      currentState = State.RUNNING_AXE;

      const results = await iframe.contentWindow.axe.run(contentDoc, {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
        resultTypes: ['violations'],
      });

      if (!iframe.isConnected) {
        throw new Error('IFRAME_DISCONNECTED');
      }

      const normalizedViolations = results.violations.map(function (v) {
        return {
          id: v.id,
          impact: v.impact,
          description: v.description,
          help: v.help,
          helpUrl: v.helpUrl,
          nodes: v.nodes.map(function (n) {
            return {
              html: n.html ? n.html.substring(0, MAX_HTML_LENGTH) : '',
              target: n.target || [],
              failureSummary: n.failureSummary || '',
            };
          }),
        };
      });

      lastResults = {
        violations: normalizedViolations,
        passes: (results.passes || []).length,
      };

      currentState = State.COMPLETE;
      updateSidebarUI();
      refreshSlideoutContent();

    } catch (err) {
      let message;
      switch (err.message) {
        case 'TIMEOUT':
          message = 'The page took too long to load. Check that the entry\'s URL is accessible and try again.';
          break;
        case 'CROSS_ORIGIN':
          message = 'Accessibility checking is not available for this site because its frontend is on a different domain than the control panel.';
          break;
        case 'LOAD_FAILED':
          message = 'Could not load the entry\'s preview. The page may have an error.';
          break;
        case 'AXE_FETCH_FAILED':
        case 'AXE_INJECT_FAILED':
          message = 'An error occurred during the accessibility check. Please try again.';
          break;
        case 'IFRAME_DISCONNECTED':
          message = 'The check was interrupted. Please try again.';
          break;
        default:
          console.error('A11y checker error:', err);
          message = 'An error occurred during the accessibility check. Please try again.';
      }

      lastErrorMessage = message;
      currentState = State.ERROR;
      updateSidebarUI();

      // Show error in slideout too
      if (slideoutContentEl) {
        slideoutContentEl.replaceChildren(
          el('div', { className: 'viget-a11y-slideout' }, [
            el('h2', { className: 'viget-a11y-slideout-title', textContent: 'Accessibility Check Results' }),
            el('div', { className: 'viget-a11y-summary viget-a11y-summary--error' }, [message]),
            el('button', {
              type: 'button',
              className: 'btn small viget-a11y-recheck-btn',
            }, ['Try Again']),
          ])
        );
        // Re-attach re-check handler to the new button
        const retryBtn = slideoutContentEl.querySelector('.viget-a11y-recheck-btn');
        if (retryBtn) {
          retryBtn.addEventListener('click', function () {
            startScanFromSlideout();
          });
        }
      }

    } finally {
      cleanupIframe(iframe, onLoad, onError);
      iframe = null;
    }
  }

  // --- Main Scan Flow ---
  async function startScan() {
    if (!ACTIONABLE_STATES.includes(currentState)) return;

    // Reset slideout
    destroySlideout();
    lastResults = null;

    let iframe = null;
    let onLoad = null;
    let onError = null;

    try {
      // 1. Fetch preview URL
      setState(State.FETCHING_URL);

      const data = { entryId, siteId };
      if (draftId) data.draftId = draftId;

      const response = await Craft.sendActionRequest(
        'POST',
        'viget-a11y-checker/check/preview-url',
        { data },
      );

      const previewUrl = response.data.url;

      // 2. Load iframe
      setState(State.LOADING_IFRAME);

      iframe = document.createElement('iframe');
      iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      iframe.setAttribute('style', 'position:absolute;width:0;height:0;border:0;overflow:hidden;');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.setAttribute('tabindex', '-1');

      await new Promise(function (resolve, reject) {
        let timeoutId = null;

        onLoad = function () {
          clearTimeout(timeoutId);
          resolve();
        };

        onError = function () {
          clearTimeout(timeoutId);
          reject(new Error('LOAD_FAILED'));
        };

        timeoutId = setTimeout(function () {
          reject(new Error('TIMEOUT'));
        }, IFRAME_TIMEOUT_MS);

        iframe.addEventListener('load', onLoad);
        iframe.addEventListener('error', onError);
        document.body.appendChild(iframe);
        iframe.src = previewUrl;
      });

      // 3. Wait for content to settle
      await new Promise(function (resolve) {
        setTimeout(resolve, AXE_SETTLE_DELAY_MS);
      });

      // 4. Verify iframe accessibility (cross-origin check)
      if (!iframe.isConnected) {
        throw new Error('IFRAME_DISCONNECTED');
      }

      let contentDoc;
      try {
        contentDoc = iframe.contentDocument;
        if (!contentDoc) throw new Error();
      } catch (e) {
        throw new Error('CROSS_ORIGIN');
      }

      // 5. Inject axe-core
      setState(State.INJECTING_AXE);

      if (!cachedAxeSource) {
        const axeResponse = await fetch(vigetA11yAxeUrl);
        if (!axeResponse.ok) throw new Error('AXE_FETCH_FAILED');
        cachedAxeSource = await axeResponse.text();
      }

      const script = contentDoc.createElement('script');
      script.textContent = cachedAxeSource;
      contentDoc.head.appendChild(script);

      if (!iframe.contentWindow.axe) {
        throw new Error('AXE_INJECT_FAILED');
      }

      // 6. Run axe-core
      setState(State.RUNNING_AXE);

      const results = await iframe.contentWindow.axe.run(contentDoc, {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
        resultTypes: ['violations'],
      });

      if (!iframe.isConnected) {
        throw new Error('IFRAME_DISCONNECTED');
      }

      // 7. Normalize results
      const normalizedViolations = results.violations.map(function (v) {
        return {
          id: v.id,
          impact: v.impact,
          description: v.description,
          help: v.help,
          helpUrl: v.helpUrl,
          nodes: v.nodes.map(function (n) {
            return {
              html: n.html ? n.html.substring(0, MAX_HTML_LENGTH) : '',
              target: n.target || [],
              failureSummary: n.failureSummary || '',
            };
          }),
        };
      });

      lastResults = {
        violations: normalizedViolations,
        passes: (results.passes || []).length,
      };

      setState(State.COMPLETE);

    } catch (err) {
      let message;
      switch (err.message) {
        case 'TIMEOUT':
          message = 'The page took too long to load. Check that the entry\'s URL is accessible and try again.';
          break;
        case 'CROSS_ORIGIN':
          message = 'Accessibility checking is not available for this site because its frontend is on a different domain than the control panel.';
          break;
        case 'LOAD_FAILED':
          message = 'Could not load the entry\'s preview. The page may have an error.';
          break;
        case 'AXE_FETCH_FAILED':
        case 'AXE_INJECT_FAILED':
          message = 'An error occurred during the accessibility check. Please try again.';
          break;
        case 'IFRAME_DISCONNECTED':
          message = 'The check was interrupted. Please try again.';
          break;
        default:
          console.error('A11y checker error:', err);
          message = 'An error occurred during the accessibility check. Please try again.';
      }

      lastErrorMessage = message;
      setState(State.ERROR);

    } finally {
      cleanupIframe(iframe, onLoad, onError);
      iframe = null;
    }
  }

  // --- Event Binding ---
  const btn = getBtn();
  if (btn) {
    btn.addEventListener('click', function () {
      startScan();
    });
  }
})();
