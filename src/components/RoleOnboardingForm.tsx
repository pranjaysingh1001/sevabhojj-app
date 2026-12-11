import { useState, type FormEvent } from 'react';
import { LocateFixed } from 'lucide-react';
import type { DietaryType, PublicUser, UserRole } from '../../database/schema';
import { api } from '../lib/api';
import { LeafletMap } from './LeafletMap';

interface RoleOnboardingFormProps {
  role: UserRole;
  title: string;
  subtitle: string;
  onSuccess: (user: PublicUser) => void;
}

const ALL_DIETS: DietaryType[] = ['Veg', 'Vegan', 'Non-Veg'];

export function RoleOnboardingForm({
  role,
  title,
  subtitle,
  onSuccess,
}: RoleOnboardingFormProps) {
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [name, setName] = useState('');
  const [organizationType, setOrganizationType] = useState(
    role === 'donor' ? 'Restaurant' : role === 'ngo' ? 'NGO / Community Shelter' : 'Local Volunteer'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(28.6139);
  const [lng, setLng] = useState(77.209);
  const [storageCapacityKg, setStorageCapacityKg] = useState('40');
  const [dailyMealRequirement, setDailyMealRequirement] = useState('100');
  const [maxServiceRadiusKm, setMaxServiceRadiusKm] = useState('15');
  const [dietaryTags, setDietaryTags] = useState<DietaryType[]>(['Veg', 'Vegan']);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleDiet = (diet: DietaryType) => {
    setDietaryTags((prev) =>
      prev.includes(diet) ? prev.filter((d) => d !== diet) : [...prev, diet]
    );
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setError('Browser geolocation is unavailable; click any spot on the map to set your pin.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(4)));
        setLng(Number(pos.coords.longitude.toFixed(4)));
        setError(null);
      },
      () => {
        setError('Location permission declined. Click anywhere on the map to choose coordinates.');
      }
    );
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'login') {
      if (!email.trim() || !password) {
        setError('Enter your registered email and password.');
        return;
      }
      setSubmitting(true);
      try {
        const res = await api.login(email.trim(), password);
        if (res.user.role !== role) {
          setError(
            `This email is registered as a ${res.user.role.toUpperCase()} account. Use the matching portal or register a separate account for this role.`
          );
          setSubmitting(false);
          return;
        }
        onSuccess(res.user);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to sign in.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (name.trim().length < 2) {
      setError('Enter your name or organization name.');
      return;
    }
    if (!address.trim()) {
      setError('Enter your pickup or drop-off street address.');
      return;
    }
    if (role === 'ngo' && dietaryTags.length === 0) {
      setError('Select at least one dietary type your kitchen or shelter accepts.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        phone: phone.trim(),
        address: address.trim(),
        lat,
        lng,
        organizationType: organizationType.trim(),
        storageCapacityKg: role === 'ngo' ? Number(storageCapacityKg) : undefined,
        dailyMealRequirement: role === 'ngo' ? Number(dailyMealRequirement) : undefined,
        maxServiceRadiusKm: role === 'ngo' ? Number(maxServiceRadiusKm) : undefined,
        dietaryTags: role === 'ngo' ? dietaryTags : undefined,
      });
      onSuccess(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto bg-[#FFFBF4] border border-[#8A7E70]/45 rounded-md p-6 sm:p-8 shadow-[0_2px_10px_rgba(32,25,18,0.08)]">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#8A7E70]/25 mb-6">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl text-[#201912]">{title}</h2>
          <p className="text-sm text-[#3A2E22]/85 mt-1">{subtitle}</p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EFE6D6] rounded self-start shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`px-3.5 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
              mode === 'register' ? 'bg-[#FFFBF4] text-[#201912]' : 'text-[#3A2E22]/75'
            }`}
          >
            New Profile
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`px-3.5 py-1.5 rounded text-xs font-semibold cursor-pointer whitespace-nowrap ${
              mode === 'login' ? 'bg-[#FFFBF4] text-[#201912]' : 'text-[#3A2E22]/75'
            }`}
          >
            Sign In
          </button>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {mode === 'register' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor={`onboard-name-${role}`} className="block text-xs font-semibold text-[#201912] mb-1.5">
                  {role === 'donor'
                    ? 'Business / Kitchen / Donor Name'
                    : role === 'ngo'
                      ? 'NGO, Shelter, or Recipient Name'
                      : 'Volunteer Full Name'}
                </label>
                <input
                  id={`onboard-name-${role}`}
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    role === 'donor'
                      ? 'e.g., Sunrise Banquet & Kitchen'
                      : role === 'ngo'
                        ? 'e.g., City Care Shelter'
                        : 'e.g., Arjun Verma'
                  }
                  className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
                />
              </div>

              <div>
                <label htmlFor={`onboard-type-${role}`} className="block text-xs font-semibold text-[#201912] mb-1.5">
                  Organization / Profile Type
                </label>
                <input
                  id={`onboard-type-${role}`}
                  type="text"
                  value={organizationType}
                  onChange={(e) => setOrganizationType(e.target.value)}
                  placeholder="Restaurant, Marriage Hall, NGO, Individual..."
                  className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor={`onboard-phone-${role}`} className="block text-xs font-semibold text-[#201912] mb-1.5">
                  Contact Phone Number
                </label>
                <input
                  id={`onboard-phone-${role}`}
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98000 00000"
                  className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
                />
              </div>

              <div>
                <label htmlFor={`onboard-address-${role}`} className="block text-xs font-semibold text-[#201912] mb-1.5">
                  Street Address / Area
                </label>
                <input
                  id={`onboard-address-${role}`}
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Enter your neighborhood & street address"
                  className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
                />
              </div>
            </div>

            {role === 'ngo' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded bg-[#FBF4E8] border border-[#8A7E70]/35">
                <div>
                  <label htmlFor="onboard-capacity" className="block text-xs font-semibold text-[#201912] mb-1">
                    Storage Capacity (kg)
                  </label>
                  <input
                    id="onboard-capacity"
                    type="number"
                    min="5"
                    max="500"
                    value={storageCapacityKg}
                    onChange={(e) => setStorageCapacityKg(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>
                <div>
                  <label htmlFor="onboard-meals" className="block text-xs font-semibold text-[#201912] mb-1">
                    Daily Meals Needed
                  </label>
                  <input
                    id="onboard-meals"
                    type="number"
                    min="1"
                    max="2000"
                    value={dailyMealRequirement}
                    onChange={(e) => setDailyMealRequirement(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>
                <div>
                  <label htmlFor="onboard-radius" className="block text-xs font-semibold text-[#201912] mb-1">
                    Max Pickup Radius (km)
                  </label>
                  <input
                    id="onboard-radius"
                    type="number"
                    min="2"
                    max="50"
                    value={maxServiceRadiusKm}
                    onChange={(e) => setMaxServiceRadiusKm(e.target.value)}
                    className="w-full px-3 py-2 rounded bg-white border border-[#8A7E70]/45 text-sm font-mono-tabular text-[#201912]"
                  />
                </div>

                <fieldset className="sm:col-span-3 pt-2 border-t border-[#8A7E70]/25">
                  <legend className="text-xs font-semibold text-[#201912] mb-2">
                    Accepted Food Dietary Types
                  </legend>
                  <div className="flex flex-wrap gap-4">
                    {ALL_DIETS.map((diet) => (
                      <label key={diet} className="inline-flex items-center gap-2 text-sm text-[#201912] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={dietaryTags.includes(diet)}
                          onChange={() => toggleDiet(diet)}
                          className="accent-[#C1440E]"
                        />
                        <span>{diet}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-semibold text-[#201912]">
                  Set Location Pin (used for Haversine distance matching)
                </span>
                <button
                  type="button"
                  onClick={handleUseGps}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#C1440E] hover:text-[#E05E22] cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                  Use My GPS
                </button>
              </div>
              <LeafletMap
                center={{ lat, lng }}
                zoom={12}
                heightClass="h-44"
                ariaLabel="Click map to place your location pin"
                markers={[
                  {
                    lat,
                    lng,
                    label: name.trim() || 'Your Location',
                    detail: address.trim() || 'Click anywhere to move',
                    kind: role,
                  },
                ]}
                onSelectLocation={(newLat, newLng) => {
                  setLat(newLat);
                  setLng(newLng);
                }}
              />
              <p className="text-xs text-[#8A7E70] font-mono-tabular mt-1">
                Pin Coordinates: {lat.toFixed(4)}, {lng.toFixed(4)}
              </p>
            </div>
          </>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor={`onboard-email-${role}`} className="block text-xs font-semibold text-[#201912] mb-1.5">
              Email Address
            </label>
            <input
              id={`onboard-email-${role}`}
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
            />
          </div>

          <div>
            <label htmlFor={`onboard-pass-${role}`} className="block text-xs font-semibold text-[#201912] mb-1.5">
              Password (min 6 characters)
            </label>
            <input
              id={`onboard-pass-${role}`}
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3.5 py-2.5 rounded bg-white border border-[#8A7E70]/45 text-sm text-[#201912] focus:outline-none focus:border-[#C1440E]"
            />
          </div>
        </div>

        {error && (
          <p role="alert" className="text-sm font-semibold text-[#B91C1C]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3.5 px-6 rounded bg-[#C1440E] text-[#FFFBF4] text-sm font-semibold hover:bg-[#E05E22] disabled:opacity-60 transition-colors cursor-pointer"
        >
          {submitting
            ? 'Saving Profile...'
            : mode === 'register'
              ? role === 'donor'
                ? 'Continue as Food Donor'
                : role === 'ngo'
                  ? 'Continue to Free Food Feed'
                  : 'Continue as Volunteer'
              : 'Sign In'}
        </button>
      </form>
    </div>
  );
}
