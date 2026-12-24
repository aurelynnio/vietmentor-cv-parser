import {
  Document,
  Font,
  Link,
  Page,
  StyleSheet,
  Text,
  View,
} from '@react-pdf/renderer';
import type { CVContent, CVData, EducationItem, ExperienceItem, ProjectItem, SkillGroup } from '@cv/contracts';
import { isSectionEmpty } from '@/lib/cv-validation';
import {
  normalizeUrlForHref,
  validateEmail,
  validateUrl,
} from '@/lib/field-validation';

export const CV_PDF_FONT_FAMILY = 'NotoSans';

let registeredKey: string | null = null;

export interface PdfFontSources {
  regular: string;
  bold: string;
}

function getDefaultFontSources(): PdfFontSources {
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  return {
    regular: `${base}/fonts/NotoSans-Regular.ttf`,
    bold: `${base}/fonts/NotoSans-Bold.ttf`,
  };
}

/**
 * Registers static Noto Sans TTF weights containing full Vietnamese glyph coverage.
 * Disables aggressive word hyphenation so Vietnamese words and technical terms
 * never split awkwardly across lines.
 */
export function ensureCvPdfFonts(sources?: PdfFontSources): void {
  const resolved = sources ?? getDefaultFontSources();
  const key = `${resolved.regular}|${resolved.bold}`;
  if (registeredKey === key) return;

  Font.register({
    family: CV_PDF_FONT_FAMILY,
    fonts: [
      { src: resolved.regular, fontWeight: 400 },
      { src: resolved.bold, fontWeight: 700 },
    ],
  });
  Font.registerHyphenationCallback((word) => [word]);
  registeredKey = key;
}

/**
 * Builds a clean ASCII download filename from the candidate's full name.
 * Handles Vietnamese đ/Đ explicitly because NFD decomposition does not split them.
 */
export function buildPdfFilename(fullName: string): string {
  const slug = fullName
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return slug ? `${slug}-cv.pdf` : 'cv-edited.pdf';
}

const styles = StyleSheet.create({
  page: {
    fontFamily: CV_PDF_FONT_FAMILY,
    fontSize: 9.5,
    lineHeight: 1.4,
    color: '#0f172a',
    backgroundColor: '#ffffff',
    paddingTop: 38,
    paddingBottom: 38,
    paddingHorizontal: 42,
  },
  header: {
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#cbd5e1',
  },
  fullName: {
    fontSize: 20,
    fontWeight: 700,
    lineHeight: 1.2,
    color: '#0f172a',
    marginBottom: 5,
  },
  contactRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    fontSize: 8.8,
    lineHeight: 1.45,
    color: '#334155',
  },
  contactItem: {
    marginRight: 12,
    marginBottom: 1.5,
  },
  link: {
    color: '#312e81',
    textDecoration: 'none',
  },
  section: {
    marginTop: 11,
  },
  sectionTitle: {
    fontSize: 10.5,
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    color: '#3730a3',
    borderBottomWidth: 0.8,
    borderBottomColor: '#cbd5e1',
    paddingBottom: 3,
    marginBottom: 7,
  },
  paragraph: {
    fontSize: 9.3,
    lineHeight: 1.42,
    color: '#1e293b',
  },
  paragraphSpacer: {
    height: 5,
  },
  entry: {
    marginBottom: 9,
  },
  entryLast: {
    marginBottom: 0,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 2,
  },
  entryHeadingGroup: {
    flex: 1,
  },
  entryTitle: {
    fontSize: 10,
    fontWeight: 700,
    color: '#0f172a',
    lineHeight: 1.32,
  },
  entrySubtitle: {
    fontSize: 9,
    color: '#334155',
    lineHeight: 1.35,
  },
  entryDate: {
    fontSize: 8.8,
    color: '#475569',
    textAlign: 'right',
    lineHeight: 1.32,
    flexShrink: 0,
  },
  metaLine: {
    fontSize: 8.8,
    color: '#334155',
    lineHeight: 1.38,
    marginTop: 1,
  },
  metaLabel: {
    fontWeight: 700,
    color: '#1e293b',
  },
  bulletList: {
    marginTop: 3,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 2.5,
  },
  bulletMarker: {
    width: 10,
    fontSize: 9.2,
    color: '#475569',
    lineHeight: 1.38,
  },
  bulletText: {
    flex: 1,
    fontSize: 9.2,
    color: '#1e293b',
    lineHeight: 1.38,
  },
  skillRow: {
    fontSize: 9.2,
    lineHeight: 1.42,
    color: '#1e293b',
    marginBottom: 3,
  },
  skillCategory: {
    fontWeight: 700,
    color: '#0f172a',
  },
});

function hasText(value: string | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function formatDateRange(startDate: string, endDate: string, isCurrent = false): string {
  const start = startDate.trim();
  const end = isCurrent ? 'Present' : endDate.trim();
  if (start && end) return `${start} – ${end}`;
  return start || end;
}

function joinParts(parts: Array<string | undefined>, separator = ' · '): string {
  return parts.filter(hasText).join(separator);
}

function MultilineText({ text, style = styles.paragraph }: { text: string; style?: typeof styles.paragraph }) {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  return (
    <View>
      {lines.map((line, index) =>
        line.trim().length === 0 ? (
          <View key={index} style={styles.paragraphSpacer} />
        ) : (
          <Text key={index} style={style}>
            {line}
          </Text>
        ),
      )}
    </View>
  );
}

interface ContactEntry {
  text: string;
  href?: string;
}

function buildContactEntries(content: CVContent): ContactEntry[] {
  const { contact } = content;
  const entries: ContactEntry[] = [];

  if (hasText(contact.email)) {
    const email = contact.email;
    entries.push({
      text: email,
      href: validateEmail(email) === null ? `mailto:${email.trim()}` : undefined,
    });
  }
  if (hasText(contact.phone)) {
    entries.push({ text: contact.phone });
  }
  if (hasText(contact.location)) {
    entries.push({ text: contact.location });
  }
  if (hasText(contact.headline)) entries.push({ text: contact.headline });
  for (const link of contact.links) {
    if (hasText(link.url)) {
      entries.push({
        text: link.label ? `${link.label}: ${link.url}` : link.url,
        href: validateUrl(link.url) === null ? normalizeUrlForHref(link.url) : undefined,
      });
    }
  }
  for (const detail of contact.otherDetails ?? []) {
    if (hasText(detail)) {
      entries.push({ text: detail });
    }
  }

  return entries;
}

function nonEmptyExperience(items: ExperienceItem[]): ExperienceItem[] {
  return items.filter(
    (item) =>
      hasText(item.role) ||
      hasText(item.company) ||
      hasText(item.location) ||
      hasText(item.startDate) ||
      hasText(item.endDate) ||
      item.highlights.some(hasText),
  );
}

function nonEmptyEducation(items: EducationItem[]): EducationItem[] {
  return items.filter(
    (item) =>
      hasText(item.institution) ||
      hasText(item.degree) ||
      hasText(item.fieldOfStudy) ||
      hasText(item.location) ||
      hasText(item.startDate) ||
      hasText(item.endDate) ||
      hasText(item.gpa) ||
      item.details.some(hasText),
  );
}

function nonEmptySkills(groups: SkillGroup[]): SkillGroup[] {
  return groups.filter(
    (group) => hasText(group.category) || group.items.some(hasText),
  );
}

function nonEmptyProjects(items: ProjectItem[]): ProjectItem[] {
  return items.filter(
    (item) =>
      hasText(item.name) ||
      hasText(item.role) ||
      hasText(item.url) ||
      hasText(item.startDate) ||
      hasText(item.endDate) ||
      hasText(item.description) ||
      item.technologies.some(hasText) ||
      item.highlights.some(hasText),
  );
}

function BulletRow({ text }: { text: string }) {
  return (
    <View style={styles.bulletRow}>
      <Text style={styles.bulletMarker}>•</Text>
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

export function CvPdfDocument({
  data,
  fontSources,
}: {
  data: CVData;
  fontSources?: PdfFontSources;
}) {
  ensureCvPdfFonts(fontSources);

  const contactEntries = buildContactEntries(data);
  const experience = nonEmptyExperience(data.experience);
  const education = nonEmptyEducation(data.education);
  const skills = nonEmptySkills(data.skills);
  const projects = nonEmptyProjects(data.projects);
  const hasHeader = hasText(data.contact.fullName) || contactEntries.length > 0;
  const documentTitle = hasText(data.contact.fullName)
    ? `${data.contact.fullName} — CV`
    : 'Edited CV';

  return (
    <Document title={documentTitle} author={data.contact.fullName || undefined}>
      <Page size="A4" style={styles.page}>
        {hasHeader ? (
          <View style={styles.header}>
            {hasText(data.contact.fullName) ? (
              <Text style={styles.fullName}>{data.contact.fullName}</Text>
            ) : null}
            {contactEntries.length > 0 ? (
              <View style={styles.contactRow}>
                {contactEntries.map((entry, index) => (
                  <View key={`${entry.text}-${index}`} style={styles.contactItem}>
                    {entry.href ? (
                      <Link src={entry.href} style={styles.link}>
                        {entry.text}
                      </Link>
                    ) : (
                      <Text>{entry.text}</Text>
                    )}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {!isSectionEmpty(data, 'summary') ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Summary</Text>
            <MultilineText text={data.summary} />
          </View>
        ) : null}

        {experience.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Experience</Text>
            {experience.map((item, index) => {
              const dateRange = formatDateRange(item.startDate, item.endDate, item.isCurrent);
              const subtitle = joinParts([item.company, item.location]);
              const bullets = item.highlights.filter(hasText);
              const firstBullet = bullets[0];
              const remainingBullets = bullets.slice(1);

              return (
                <View
                  key={item.id}
                  style={index === experience.length - 1 ? styles.entryLast : styles.entry}
                >
                  <View wrap={false} style={styles.entryHeader}>
                    <View style={styles.entryHeadingGroup}>
                      {hasText(item.role) ? (
                        <Text style={styles.entryTitle}>{item.role}</Text>
                      ) : null}
                      {subtitle ? (
                        <Text style={styles.entrySubtitle}>{subtitle}</Text>
                      ) : null}
                    </View>
                    {dateRange ? (
                      <Text style={styles.entryDate}>{dateRange}</Text>
                    ) : null}
                  </View>
                  {firstBullet ? (
                    <View style={styles.bulletList}>
                      <BulletRow text={firstBullet} />
                    </View>
                  ) : null}
                  {remainingBullets.length > 0 ? (
                    <View>
                      {remainingBullets.map((bullet, bulletIndex) => (
                        <BulletRow key={bulletIndex} text={bullet} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {education.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Education</Text>
            {education.map((item, index) => {
              const dateRange = formatDateRange(item.startDate, item.endDate, item.isCurrent);
              const degreeLine = joinParts([
                joinParts([item.degree, item.fieldOfStudy], ' — '),
                item.location,
              ]);
              const gpaText = hasText(item.gpa)
                ? /^gpa\b/i.test(item.gpa.trim())
                  ? item.gpa
                  : `GPA: ${item.gpa}`
                : '';

              return (
                <View
                  key={item.id}
                  style={index === education.length - 1 ? styles.entryLast : styles.entry}
                >
                  <View wrap={false} style={styles.entryHeader}>
                    <View style={styles.entryHeadingGroup}>
                      {hasText(item.institution) ? (
                        <Text style={styles.entryTitle}>{item.institution}</Text>
                      ) : null}
                      {degreeLine ? (
                        <Text style={styles.entrySubtitle}>{degreeLine}</Text>
                      ) : null}
                    </View>
                    {dateRange ? (
                      <Text style={styles.entryDate}>{dateRange}</Text>
                    ) : null}
                  </View>
                  {gpaText ? <Text style={styles.metaLine}>{gpaText}</Text> : null}
                  {item.details.some(hasText) ? (
                    <View style={{ marginTop: 2 }}>
                      <MultilineText text={item.details.filter(hasText).join('\n')} style={styles.metaLine} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {skills.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Skills</Text>
            {skills.map((group) => {
              const items = group.items.filter(hasText);
              return (
                <Text key={group.id} style={styles.skillRow}>
                  {hasText(group.category) ? (
                    <Text style={styles.skillCategory}>
                      {group.category}
                      {items.length > 0 ? ': ' : ''}
                    </Text>
                  ) : null}
                  {items.join(', ')}
                </Text>
              );
            })}
          </View>
        ) : null}

        {projects.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Projects</Text>
            {projects.map((item, index) => {
              const dateRange = formatDateRange(item.startDate, item.endDate, item.isCurrent);
              const techItems = item.technologies.filter(hasText);
              const bullets = item.highlights.filter(hasText);
              const firstBullet = bullets[0];
              const remainingBullets = bullets.slice(1);
              const urlHref =
                hasText(item.url) && validateUrl(item.url) === null
                  ? normalizeUrlForHref(item.url)
                  : undefined;

              return (
                <View
                  key={item.id}
                  style={index === projects.length - 1 ? styles.entryLast : styles.entry}
                >
                  <View wrap={false} style={styles.entryHeader}>
                    <View style={styles.entryHeadingGroup}>
                      {hasText(item.name) ? (
                        <Text style={styles.entryTitle}>{item.name}</Text>
                      ) : null}
                      {hasText(item.role) ? (
                        <Text style={styles.entrySubtitle}>{item.role}</Text>
                      ) : null}
                    </View>
                    {dateRange ? (
                      <Text style={styles.entryDate}>{dateRange}</Text>
                    ) : null}
                  </View>
                  {hasText(item.url) ? (
                    <Text style={styles.metaLine}>
                      {urlHref ? (
                        <Link src={urlHref} style={styles.link}>
                          {item.url}
                        </Link>
                      ) : (
                        item.url
                      )}
                    </Text>
                  ) : null}
                  {hasText(item.description) ? <MultilineText text={item.description} style={styles.metaLine} /> : null}
                  {techItems.length > 0 ? (
                    <Text style={styles.metaLine}>
                      <Text style={styles.metaLabel}>Technologies: </Text>
                      {techItems.join(', ')}
                    </Text>
                  ) : null}
                  {firstBullet ? (
                    <View style={styles.bulletList}>
                      <BulletRow text={firstBullet} />
                    </View>
                  ) : null}
                  {remainingBullets.length > 0 ? (
                    <View>
                      {remainingBullets.map((bullet, bulletIndex) => (
                        <BulletRow key={bulletIndex} text={bullet} />
                      ))}
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {data.additionalSections.filter((section) => hasText(section.title) || section.items.some(hasText)).map((section) => (
          <View key={section.id} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title || 'Additional information'}</Text>
            {section.items.filter(hasText).map((item, index) => <BulletRow key={`${section.id}-${index}`} text={item} />)}
          </View>
        ))}
      </Page>
    </Document>
  );
}
