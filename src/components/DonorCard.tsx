import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
} from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { formatWhatsAppLink } from '../api/client';
import type { PublicDonorPin } from './NearbyDonorsMap';

interface DonorCardProps {
  donor: PublicDonorPin;
  onViewOnMap?: (donor: PublicDonorPin) => void;
  highlighted?: boolean;
}

export function DonorCard({ donor, onViewOnMap, highlighted = false }: DonorCardProps) {
  const { t, lang } = useLanguage();

  return (
    <article
      className="donor-card"
      style={
        highlighted
          ? { borderColor: 'var(--primary)', boxShadow: '0 0 0 2px var(--primary-soft)' }
          : undefined
      }
    >
      <div className="donor-card-header">
        <div>
          <h3 style={{ margin: '0 0 0.25rem', fontSize: '1.15rem' }}>{donor.full_name}</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            <span className="badge badge-success">
              {donor.availability === 'available' ? t('available') : t('unavailable')}
            </span>
            <span className="badge badge-red">
              {donor.donation_type === 'free'
                ? t('freeDonation')
                : t('compensatedDonation')}
            </span>
            {donor.is_verified && (
              <span className="badge badge-success">
                <CheckCircle2 size={14} aria-hidden="true" />
                {t('verifiedBadge')}
              </span>
            )}
            {donor.is_eligible === false ? (
              <span className="badge badge-warning">
                {lang === 'bn'
                  ? `বিরতি (${donor.days_remaining ?? ''} দিন বাকি)`
                  : `Cooldown (${donor.days_remaining ?? ''}d left)`}
              </span>
            ) : (
              <span className="badge badge-success">
                {lang === 'bn' ? 'রক্তদানের উপযুক্ত (৯০+ দিন)' : 'Eligible (90+ days)'}
              </span>
            )}
          </div>
        </div>

        <span className="blood-badge" aria-label={`${t('bloodGroup')}: ${donor.blood_group}`}>
          {donor.blood_group}
        </span>
      </div>

      <div style={{ fontSize: '0.94rem', color: 'var(--text-muted)', display: 'grid', gap: '0.3rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text)' }}>
          <MapPin size={16} aria-hidden="true" style={{ color: 'var(--primary)', flexShrink: 0 }} />
          <span>
            {donor.upazila}, {donor.district}, {donor.division}
          </span>
        </div>

        {donor.approx_distance_km !== null && (
          <div style={{ color: 'var(--primary)', fontWeight: 700 }}>
            ~ {donor.approx_distance_km} {t('kmUnit')} —{' '}
            <span style={{ fontWeight: 500, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              {t('approxDistanceLabel')}
            </span>
          </div>
        )}

        <div>
          <strong>{t('phoneNumber')}:</strong> {donor.phone}
        </div>
        <div>
          <strong>{t('whatsappNumber')}:</strong> {donor.whatsapp}
        </div>
        <div>
          <strong>{t('lastDonated')}:</strong>{' '}
          {donor.last_donation_date || t('neverDonated')}
        </div>
        {donor.facebook_url && (
          <div>
            <a
              href={donor.facebook_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontWeight: 600 }}
            >
              <ExternalLink size={15} aria-hidden="true" />
              {t('facebookBtn')}
            </a>
          </div>
        )}
      </div>

      <div className="donor-actions">
        <a href={`tel:${donor.phone}`} className="btn btn-primary btn-sm" style={{ flex: '1 1 110px' }}>
          <Phone size={16} aria-hidden="true" />
          {t('callBtn')}
        </a>

        <a
          href={formatWhatsAppLink(
            donor.whatsapp,
            lang === 'bn'
              ? `আসসালামু আলাইকুম ${donor.full_name}, BloodLink থেকে আপনার সাথে জরুরি ${donor.blood_group} রক্তের জন্য যোগাযোগ করছি।`
              : `Hello ${donor.full_name}, contacting you via BloodLink regarding ${donor.blood_group} blood donation.`
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-whatsapp btn-sm"
          style={{ flex: '1 1 120px' }}
        >
          <MessageCircle size={16} aria-hidden="true" />
          {t('whatsappBtn')}
        </a>

        {onViewOnMap ? (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onViewOnMap(donor)}
            style={{ flex: '1 1 120px' }}
          >
            <MapPin size={16} aria-hidden="true" />
            {t('viewOnMapBtn')}
          </button>
        ) : (
          <Link
            to={`/nearby-donors?lat=${donor.approx_lat}&lng=${donor.approx_lng}&blood_group=${encodeURIComponent(
              donor.blood_group
            )}&donor=${donor.id}`}
            className="btn btn-outline btn-sm"
            style={{ flex: '1 1 120px' }}
          >
            <MapPin size={16} aria-hidden="true" />
            {t('viewOnMapBtn')}
          </Link>
        )}
      </div>
    </article>
  );
}
