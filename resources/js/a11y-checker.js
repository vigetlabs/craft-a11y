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

  // --- Initialization ---
  const container = document.getElementById('viget-a11y-container');
  if (!container) return;

  const entryId = container.dataset.entryId;
  const siteId = container.dataset.siteId;
  const draftId = container.dataset.draftId || null;

  let currentState = State.IDLE;
  let currentToken = null;
  let cachedAxeSource = null;
  let lastResults = null;
  let slideoutInstance = null;

  // --- Cancellation Token ---
  function createCancelToken() {
    let cancelled = false;
    return {
      get cancelled() { return cancelled; },
      cancel() { cancelled = true; },
      throwIfCancelled() {
        if (cancelled) throw new Error('Cancelled');
      },
    };
  }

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

  // --- State Transitions ---
  function setState(newState) {
    currentState = newState;
    updateSidebarUI();
  }

  function updateSidebarUI() {
    const btn = getBtn();
    const statusEl = getStatusEl();
    const resultsEl = getResultsEl();
    if (!btn || !statusEl || !resultsEl) return;

    switch (currentState) {
      case State.IDLE:
        btn.disabled = false;
        btn.textContent = 'Check Accessibility';
        statusEl.textContent = '';
        resultsEl.innerHTML = '';
        break;

      case State.FETCHING_URL:
      case State.LOADING_IFRAME:
      case State.INJECTING_AXE:
      case State.RUNNING_AXE:
        btn.disabled = true;
        btn.textContent = 'Checking…';
        statusEl.textContent = 'Checking accessibility…';
        resultsEl.innerHTML = '';
        break;

      case State.COMPLETE:
        btn.disabled = false;
        btn.textContent = 'Re-check';
        renderSidebarResults(statusEl, resultsEl);
        break;

      case State.ERROR:
        btn.disabled = false;
        btn.textContent = 'Try Again';
        break;
    }
  }

  // --- Sidebar Results ---
  function renderSidebarResults(statusEl, resultsEl) {
    if (!lastResults) return;

    const { violations, passes } = lastResults;
    const violationCount = violations.length;
    const passCount = passes;

    resultsEl.innerHTML = '';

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
            el('span', { className: 'viget-a11y-impact viget-a11y-impact--' + impact }, [
              counts[impact] + ' ' + IMPACT_LABELS[impact],
            ])
          );
        }
      }
      resultsEl.appendChild(summary);
    }

    if (passCount > 0) {
      resultsEl.appendChild(
        el('div', { className: 'viget-a11y-pass-count' }, [
          passCount + ' rule' + (passCount !== 1 ? 's' : '') + ' passed',
        ])
      );
    }

    const viewLink = el('button', {
      type: 'button',
      className: 'viget-a11y-view-link btn small',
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

    const $content = buildSlideoutContent();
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
      slideoutInstance = null;
    }
  }

  function buildSlideoutContent() {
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
      destroySlideout();
      startScan();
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
        summaryEl.appendChild(
          el('span', { className: 'viget-a11y-impact viget-a11y-impact--' + impact }, [
            IMPACT_LABELS[impact],
          ])
        );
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

    // Passes section (collapsed, lazy-rendered)
    if (passes > 0) {
      const passSection = el('details', { className: 'viget-a11y-passes-section' });
      const passSummary = el('summary', {}, [
        el('h3', { textContent: 'Passed Rules (' + passes + ')' }),
      ]);
      passSection.appendChild(passSummary);

      if (lastResults.passDetails && lastResults.passDetails.length > 0) {
        let passListBuilt = false;
        passSection.addEventListener('toggle', function () {
          if (passSection.open && !passListBuilt) {
            passListBuilt = true;
            const passList = el('div', { className: 'viget-a11y-pass-list' });
            for (const rule of lastResults.passDetails) {
              const item = el('div', { className: 'viget-a11y-pass-item' });
              item.appendChild(el('span', { className: 'viget-a11y-pass-icon', textContent: '\u2713' }));
              const text = el('span');
              text.textContent = rule.description || rule.id;
              item.appendChild(text);
              passList.appendChild(item);
            }
            passSection.appendChild(passList);
          }
        });
      }

      wrapper.appendChild(passSection);
    }

    return $(wrapper);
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

        // HTML snippet
        if (node.html) {
          const code = el('code', { className: 'viget-a11y-node-html' });
          code.textContent = node.html.length > MAX_HTML_LENGTH
            ? node.html.substring(0, MAX_HTML_LENGTH) + '…'
            : node.html;
          nodeEl.appendChild(code);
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

  // --- Main Scan Flow ---
  async function startScan() {
    if (!ACTIONABLE_STATES.includes(currentState)) return;

    // Cancel any previous scan
    if (currentToken) currentToken.cancel();
    const token = createCancelToken();
    currentToken = token;

    // Reset slideout
    destroySlideout();
    lastResults = null;

    let iframe = null;
    let onLoad = null;
    let onError = null;

    try {
      // 1. Fetch preview URL
      setState(State.FETCHING_URL);
      token.throwIfCancelled();

      const data = { entryId, siteId };
      if (draftId) data.draftId = draftId;

      const response = await Craft.sendActionRequest(
        'POST',
        'viget-a11y-checker/check/preview-url',
        { data },
      );
      token.throwIfCancelled();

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

      token.throwIfCancelled();

      // 3. Wait for content to settle
      await new Promise(function (resolve) {
        setTimeout(resolve, AXE_SETTLE_DELAY_MS);
      });

      token.throwIfCancelled();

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
      token.throwIfCancelled();

      if (!cachedAxeSource) {
        const axeResponse = await fetch(vigetA11yAxeUrl);
        if (!axeResponse.ok) throw new Error('AXE_FETCH_FAILED');
        cachedAxeSource = await axeResponse.text();
      }
      token.throwIfCancelled();

      const script = contentDoc.createElement('script');
      script.textContent = cachedAxeSource;
      contentDoc.head.appendChild(script);

      if (!iframe.contentWindow.axe) {
        throw new Error('AXE_INJECT_FAILED');
      }

      // 6. Run axe-core
      setState(State.RUNNING_AXE);
      token.throwIfCancelled();

      const results = await iframe.contentWindow.axe.run(contentDoc, {
        runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'],
        resultTypes: ['violations'],
      });

      token.throwIfCancelled();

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

      const passDetails = (results.passes || []).map(function (p) {
        return {
          id: p.id,
          description: p.description,
        };
      });

      lastResults = {
        violations: normalizedViolations,
        passes: (results.passes || []).length,
        passDetails: passDetails,
      };

      setState(State.COMPLETE);

    } catch (err) {
      if (token.cancelled) return;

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

      const statusEl = getStatusEl();
      if (statusEl) statusEl.textContent = message;
      setState(State.ERROR);

    } finally {
      cleanupIframe(iframe, onLoad, onError);
      iframe = null;
    }
  }

  // --- Event Binding ---
  const btn = container.querySelector('.viget-a11y-check-btn');
  btn.addEventListener('click', function () {
    startScan();
  });
})();
