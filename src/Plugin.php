<?php

namespace viget\a11ychecker;

use Craft;
use craft\elements\Entry;
use craft\events\DefineHtmlEvent;
use craft\events\RegisterUrlRulesEvent;
use craft\web\UrlManager;
use craft\web\View;
use viget\a11ychecker\assets\A11yCheckerAsset;
use yii\base\Event;

class Plugin extends \craft\base\Plugin
{
    public function init(): void
    {
        parent::init();

        if (!Craft::$app->getRequest()->getIsCpRequest()) {
            return;
        }

        $this->_registerUrlRules();
        $this->_registerSidebarHtml();
    }

    private function _registerUrlRules(): void
    {
        Event::on(
            UrlManager::class,
            UrlManager::EVENT_REGISTER_CP_URL_RULES,
            function (RegisterUrlRulesEvent $event) {
                $event->rules['viget-a11y-checker/check/<action>'] = 'viget-a11y-checker/check/<action>';
            }
        );
    }

    private function _registerSidebarHtml(): void
    {
        Event::on(
            Entry::class,
            Entry::EVENT_DEFINE_SIDEBAR_HTML,
            function (DefineHtmlEvent $event) {
                /** @var Entry $entry */
                $entry = $event->sender;

                if ($entry->getIsRevision()) {
                    return;
                }

                $previewTargets = $entry->getPreviewTargets();
                if (empty($previewTargets)) {
                    return;
                }

                $view = Craft::$app->getView();
                $bundle = $view->registerAssetBundle(A11yCheckerAsset::class);
                $view->registerJsVar('vigetA11yAxeUrl', $bundle->baseUrl . '/js/vendor/axe.min.js');

                $entryId = (int) $entry->getCanonicalId();
                $siteId = (int) $entry->siteId;
                $draftId = $entry->draftId ? (int) $entry->draftId : '';

                $event->html .= <<<HTML
                <fieldset id="viget-a11y-container" data-entry-id="{$entryId}" data-site-id="{$siteId}" data-draft-id="{$draftId}">
                    <legend class="h6">Accessibility</legend>
                    <div class="viget-a11y-sidebar">
                        <button type="button" class="btn viget-a11y-check-btn">Check Accessibility</button>
                        <div class="viget-a11y-status" role="status" aria-live="polite"></div>
                        <div class="viget-a11y-results"></div>
                    </div>
                </fieldset>
                HTML;
            }
        );
    }
}
