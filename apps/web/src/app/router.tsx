import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppShell } from '../components/layout/AppShell';
import { AdaptationPage } from '../features/studio/pages/AdaptationPage';
import { QuizEditorPage } from '../features/studio/pages/QuizEditorPage';
import { TopicMaterialsPage } from '../features/studio/pages/TopicMaterialsPage';
import { TopicQuizzesPage } from '../features/studio/pages/TopicQuizzesPage';
import { TopicsPage } from '../features/studio/pages/TopicsPage';
import { AttemptResultPage } from '../features/player/pages/AttemptResultPage';
import { PlayerQuizzesPage } from '../features/player/pages/PlayerQuizzesPage';
import { PlayQuizPage } from '../features/player/pages/PlayQuizPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { paths } from './paths';

/**
 * Маршрутизация SPA (Этап 9).
 *
 * Две области разделены на уровне дерева маршрутов: `/studio/*` живёт внутри
 * оболочки режима «Студия», `/play/*` — внутри «Плеера». Поэтому переключение
 * области меняет состав рельса, а не просто подсвечивает пункт меню.
 */
export const router = createBrowserRouter([
  { path: '/', element: <Navigate to={paths.studio.topics} replace /> },
  {
    path: paths.studio.root,
    element: <AppShell mode="studio" />,
    children: [
      { index: true, element: <Navigate to={paths.studio.topics} replace /> },
      { path: 'topics', element: <TopicsPage /> },
      { path: 'topics/:topicId', element: <TopicMaterialsPage /> },
      { path: 'topics/:topicId/quizzes', element: <TopicQuizzesPage /> },
      { path: 'quizzes/:quizId', element: <QuizEditorPage /> },
      { path: 'adaptation', element: <AdaptationPage /> },
    ],
  },
  {
    path: paths.player.root,
    element: <AppShell mode="player" />,
    children: [
      { index: true, element: <PlayerQuizzesPage /> },
      { path: 'quizzes/:quizId', element: <PlayQuizPage /> },
      { path: 'attempts/:attemptId', element: <AttemptResultPage /> },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
