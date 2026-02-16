<?php

namespace viget\a11ychecker\controllers;

use Craft;
use craft\elements\Entry;
use craft\helpers\UrlHelper;
use craft\web\Controller;
use yii\web\ForbiddenHttpException;
use yii\web\Response;

class CheckController extends Controller
{
    public function actionPreviewUrl(): Response
    {
        $this->requireCpRequest();
        $this->requirePostRequest();
        $this->requireAcceptsJson();

        $entryId = (int) $this->request->getRequiredBodyParam('entryId');
        $siteId = (int) $this->request->getRequiredBodyParam('siteId');
        $draftId = $this->request->getBodyParam('draftId');

        $query = Entry::find()
            ->id($entryId)
            ->siteId($siteId)
            ->status(null);

        if ($draftId) {
            $query->draftId((int) $draftId);
        }

        $entry = $query->one();

        if (!$entry) {
            // Intentional anti-enumeration pattern
            throw new ForbiddenHttpException('Entry not found.');
        }

        $user = Craft::$app->getUser()->getIdentity();
        if (!$entry->canView($user)) {
            throw new ForbiddenHttpException('You do not have permission to view this entry.');
        }

        $previewTargets = $entry->getPreviewTargets();
        if (empty($previewTargets)) {
            return $this->asFailure('Entry has no preview URL.');
        }

        $url = $previewTargets[0]['url'];

        $token = Craft::$app->getTokens()->createPreviewToken(
            ['preview/preview', [
                'elementType' => Entry::class,
                'canonicalId' => $entry->getCanonicalId(),
                'siteId' => $entry->siteId,
                'draftId' => $entry->draftId,
                'revisionId' => null,
                'userId' => Craft::$app->getUser()->getId(),
            ]],
            usageLimit: 2,
        );

        $tokenParam = Craft::$app->getConfig()->getGeneral()->tokenParam;
        $previewUrl = UrlHelper::urlWithParams($url, [
            $tokenParam => $token,
        ]);

        return $this->asJson([
            'mode' => 'iframe',
            'url' => $previewUrl,
            'siteId' => $entry->siteId,
        ]);
    }
}
