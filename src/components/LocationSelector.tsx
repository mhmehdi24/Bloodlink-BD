import {
  BANGLADESH_DIVISIONS,
  getDistrictsByDivision,
  getUpazilasByDistrict,
} from '../data/bangladeshLocations';
import { useLanguage } from '../context/LanguageContext';

interface LocationSelectorProps {
  division: string;
  district: string;
  upazila: string;
  onChange: (next: { division: string; district: string; upazila: string }) => void;
  required?: boolean;
  allowAll?: boolean;
  idPrefix?: string;
}

export function LocationSelector({
  division,
  district,
  upazila,
  onChange,
  required = false,
  allowAll = false,
  idPrefix = 'loc',
}: LocationSelectorProps) {
  const { lang, t } = useLanguage();
  const districts = division ? getDistrictsByDivision(division) : [];
  const upazilas = division && district ? getUpazilasByDistrict(division, district) : [];

  return (
    <>
      <div className="field">
        <label htmlFor={`${idPrefix}-division`}>
          {t('division')} {required && <span aria-hidden="true">*</span>}
        </label>
        <select
          id={`${idPrefix}-division`}
          name="division"
          value={division}
          required={required}
          onChange={(e) =>
            onChange({
              division: e.target.value,
              district: '',
              upazila: '',
            })
          }
        >
          <option value="">
            {allowAll ? t('allDivisions') : t('selectDivision')}
          </option>
          {BANGLADESH_DIVISIONS.map((div) => (
            <option key={div.value} value={div.value}>
              {lang === 'bn' ? `${div.bn} (${div.value})` : div.value}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-district`}>
          {t('district')} {required && <span aria-hidden="true">*</span>}
        </label>
        <select
          id={`${idPrefix}-district`}
          name="district"
          value={district}
          required={required}
          disabled={!division}
          onChange={(e) =>
            onChange({
              division,
              district: e.target.value,
              upazila: '',
            })
          }
        >
          <option value="">
            {allowAll ? t('allDistricts') : t('selectDistrict')}
          </option>
          {districts.map((dist) => (
            <option key={dist.value} value={dist.value}>
              {lang === 'bn' ? `${dist.bn} (${dist.value})` : dist.value}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label htmlFor={`${idPrefix}-upazila`}>
          {t('upazila')} {required && <span aria-hidden="true">*</span>}
        </label>
        <select
          id={`${idPrefix}-upazila`}
          name="upazila"
          value={upazila}
          required={required}
          disabled={!district}
          onChange={(e) =>
            onChange({
              division,
              district,
              upazila: e.target.value,
            })
          }
        >
          <option value="">
            {allowAll ? t('allUpazilas') : t('selectUpazila')}
          </option>
          {upazilas.map((u) => (
            <option key={u.value} value={u.value}>
              {lang === 'bn' ? `${u.bn} (${u.value})` : u.value}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
