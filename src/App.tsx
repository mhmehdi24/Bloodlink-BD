import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { AuthProvider } from './context/AuthContext';
import { Navbar } from './components/Navbar';
import { HomePage } from './pages/HomePage';
import { DonorRegisterPage } from './pages/DonorRegisterPage';
import { PatientRequestPage } from './pages/PatientRequestPage';
import { FindDonorsPage } from './pages/FindDonorsPage';
import { NearbyDonorsPage } from './pages/NearbyDonorsPage';
import { EmergencyPage } from './pages/EmergencyPage';
import { LoginPage } from './pages/LoginPage';
import { DonorDashboardPage } from './pages/DonorDashboardPage';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { MyRequestsPage } from './pages/MyRequestsPage';

function Footer() {
  const { lang } = useLanguage();
  return (
    <footer className="site-footer">
      <div className="container" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '0.5rem' }}>
        <span>
          <strong>BloodLink Bangladesh</strong> —{' '}
          {lang === 'bn'
            ? 'রক্ত খুঁজুন, জীবন বাঁচান • রক্তদাতা ও রোগীর সরাসরি সংযোগ'
            : 'Find Blood Donors Near You • Direct Donor-Patient Connection'}
        </span>
        <span>
          {lang === 'bn'
            ? 'গোপনীয়তা সুরক্ষিত • Google Maps দ্বারা চালিত'
            : 'Privacy-Protected • Powered by Google Maps'}
        </span>
      </div>
    </footer>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <Navbar />
          <main>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/find-donors" element={<FindDonorsPage />} />
              <Route path="/register" element={<DonorRegisterPage />} />
              <Route path="/register-donor" element={<DonorRegisterPage />} />
              <Route path="/nearby-donors" element={<NearbyDonorsPage />} />
              <Route path="/emergency" element={<EmergencyPage />} />
              <Route path="/patient-request" element={<PatientRequestPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/dashboard" element={<DonorDashboardPage />} />
              <Route path="/my-requests" element={<MyRequestsPage />} />
              <Route path="/admin" element={<AdminPanelPage />} />
            </Routes>
          </main>
          <Footer />
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;
