import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { BottomNav } from './components/BottomNav';
import { Toast } from './components/Toast';
import { PlanPage } from './pages/PlanPage';
import { PracticePage } from './pages/PracticePage';
import { WrongFavPage } from './pages/WrongFavPage';
import { ProfilePage } from './pages/ProfilePage';
import { QuizSession } from './pages/QuizSession';

const AppShell: React.FC = () => {
  const { activeTab, setActiveTab, activeSession, state } = useApp();
  const wrongCount = Object.keys(state.wrongBook).length;

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#111827] dark:bg-[#0E141B] dark:text-[#F1F5F9]">
      {activeSession ? (
        <QuizSession
          key={`${activeSession.mode}-${activeSession.title}-${activeSession.questionIds.join(',')}`}
          config={activeSession}
        />
      ) : (
        <>
          {activeTab === 'plan' && <PlanPage />}
          {activeTab === 'practice' && <PracticePage />}
          {activeTab === 'collection' && <WrongFavPage />}
          {activeTab === 'profile' && <ProfilePage />}
          <BottomNav
            activeTab={activeTab}
            onChange={setActiveTab}
            wrongCount={wrongCount}
          />
        </>
      )}
      <Toast />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
