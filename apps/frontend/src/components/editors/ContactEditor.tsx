'use client';

import { Plus, Trash2 } from 'lucide-react';
import { useFormContext, useFormState } from 'react-hook-form';
import { Button, IconButton, TextField } from '@/components/ui/Fields';
import { createId, type ContactInfo, type CVContent } from '@cv/contracts';

export function ContactEditor({
  value,
  onChange,
}: {
  value: ContactInfo;
  onChange: (value: ContactInfo) => void;
}) {
  const { control } = useFormContext<CVContent>();
  const { errors } = useFormState({ control, name: 'contact', exact: false });
  const update = (patch: Partial<ContactInfo>) => onChange({ ...value, ...patch });
  const updateDetail = (index: number, text: string) =>
    update({ otherDetails: value.otherDetails.map((item, i) => (i === index ? text : item)) });
  const updateLink = (index: number, patch: Partial<ContactInfo['links'][number]>) =>
    update({ links: value.links.map((item, i) => (i === index ? { ...item, ...patch } : item)) });

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          id="contact-full-name"
          label="Full name"
          value={value.fullName}
          onChange={(event) => update({ fullName: event.target.value })}
          placeholder="e.g. Lê Minh Khôi"
          autoComplete="name"
        />
        <TextField
          id="contact-headline"
          label="Professional headline"
          value={value.headline}
          onChange={(event) => update({ headline: event.target.value })}
          placeholder="e.g. Software Engineer"
        />
        <TextField
          id="contact-email"
          label="Email"
          type="email"
          inputMode="email"
          value={value.email}
          onChange={(event) => update({ email: event.target.value })}
          placeholder="name@example.com"
          autoComplete="email"
          error={errors.contact?.email?.message}
        />
        <TextField
          id="contact-phone"
          label="Phone"
          type="tel"
          inputMode="tel"
          value={value.phone}
          onChange={(event) => update({ phone: event.target.value })}
          placeholder="+84 912 345 678"
          autoComplete="tel"
        />
        <TextField
          id="contact-location"
          label="Location"
          value={value.location}
          onChange={(event) => update({ location: event.target.value })}
          placeholder="TP. Hồ Chí Minh, Việt Nam"
          autoComplete="address-level2"
          containerClassName="sm:col-span-2"
        />
      </div>

      <section aria-labelledby="contact-links-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="contact-links-heading" className="text-sm font-medium text-slate-800">
            Contact links
          </h3>
          <Button
            variant="secondary"
            onClick={() =>
              update({ links: [...value.links, { id: createId(), label: '', url: '' }] })
            }
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add link
          </Button>
        </div>
        {value.links.map((link, index) => (
          <div
            key={link.id}
            className="mt-3 grid gap-2 sm:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)_auto] sm:items-start"
          >
            <TextField
              id={`contact-link-label-${link.id}`}
              label="Link label"
              value={link.label}
              onChange={(event) => updateLink(index, { label: event.target.value })}
              placeholder="LinkedIn"
            />
            <TextField
              id={`contact-link-url-${link.id}`}
              label="URL"
              value={link.url}
              onChange={(event) => updateLink(index, { url: event.target.value })}
              placeholder="linkedin.com/in/you"
              error={errors.contact?.links?.[index]?.url?.message}
            />
            <IconButton
              variant="danger"
              label={`Remove ${link.label || `link ${index + 1}`}`}
              className="sm:mt-7"
              onClick={() => update({ links: value.links.filter((_, i) => i !== index) })}
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </div>
        ))}
      </section>

      <section aria-labelledby="contact-details-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 id="contact-details-heading" className="text-sm font-medium text-slate-800">
              Additional contact details
            </h3>
            <p className="mt-0.5 text-xs leading-5 text-slate-600">
              Keep details such as Zalo, Skype, or date of birth.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => update({ otherDetails: [...value.otherDetails, ''] })}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add detail
          </Button>
        </div>
        {value.otherDetails.map((detail, index) => (
          <div key={`detail-${index}`} className="mt-2 flex items-start gap-2">
            <TextField
              id={`contact-other-${index}`}
              label={`Additional contact detail ${index + 1}`}
              hideLabel
              value={detail}
              onChange={(event) => updateDetail(index, event.target.value)}
              placeholder="e.g. Zalo: 0900 000 000"
              containerClassName="min-w-0 flex-1"
            />
            <IconButton
              variant="danger"
              label={`Remove contact detail ${index + 1}`}
              onClick={() =>
                update({ otherDetails: value.otherDetails.filter((_, i) => i !== index) })
              }
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </IconButton>
          </div>
        ))}
      </section>
    </div>
  );
}
