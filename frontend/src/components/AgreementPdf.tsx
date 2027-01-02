import { Document, Font, Link, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import type { Agreement, Choice, SignatureRow } from "@/lib/documents/agreement";
import type { Clause, Inline } from "@/lib/documents/terms";

const FONT_FAMILY = "Noto Serif";

/** Must be called before rendering. `baseUrl` is a URL path or directory holding the font files. */
export function registerPdfFonts(baseUrl: string) {
  Font.register({
    family: FONT_FAMILY,
    fonts: [
      { src: `${baseUrl}/NotoSerif-Regular.ttf`, fontWeight: 400 },
      { src: `${baseUrl}/NotoSerif-Bold.ttf`, fontWeight: 700 },
    ],
  });
  Font.registerHyphenationCallback(breakLongWord);
}

/**
 * Lets long words such as email addresses wrap instead of overflowing. 18 of the
 * widest characters fit in a signature table column, the narrowest space we fill.
 * Breaks never add a hyphen, which would alter a name or an address.
 */
export function breakLongWord(word: string) {
  if (word.length <= 18) return [word];
  const parts = word.match(/[^@./_]{1,6}[@./_]*|[@./_]+/g) ?? [word];
  return parts.map((string) => ({ string, hyphen: null }));
}

const CLAUSE_INDENT = 14;

const BORDER = "0.75pt solid #444";

const styles = StyleSheet.create({
  page: {
    fontFamily: FONT_FAMILY,
    fontSize: 9.5,
    lineHeight: 1.4,
    // Ligatures such as "fi" lose letters when text is copied or searched.
    fontFeatureSettings: { liga: 0 },
    paddingTop: 44,
    paddingBottom: 50,
    paddingHorizontal: 60,
  },
  title: { fontSize: 17, lineHeight: 1.3, fontWeight: 700, marginBottom: 8 },
  heading: { fontSize: 11, fontWeight: 700, marginTop: 7, marginBottom: 1 },
  hint: { fontSize: 8, color: "#555" },
  paragraph: { marginTop: 2 },
  bold: { fontWeight: 700 },
  link: { color: "#1d4ed8" },
  choice: { flexDirection: "row", marginTop: 3 },
  checkbox: {
    width: 9,
    height: 9,
    marginTop: 3,
    marginRight: 7,
    border: BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxMark: { width: 5, height: 5, backgroundColor: "#111" },
  fill: { flex: 1 },
  signing: { marginTop: 10 },
  table: { marginTop: 6, borderTop: BORDER, borderLeft: BORDER },
  row: { flexDirection: "row" },
  signingRow: { minHeight: 30 },
  cell: { flex: 1, padding: 3.5, borderRight: BORDER, borderBottom: BORDER },
  labelCell: { flex: 0.6 },
  clause: { flexDirection: "row", marginBottom: 7 },
  clauseNumber: { width: 28 },
  attribution: { fontSize: 8, color: "#555", marginTop: 8 },
  pageNumber: {
    position: "absolute",
    // Not `bottom`: react-pdf drops bottom-anchored dynamic text when the page sets a lineHeight.
    top: 756,
    left: 0,
    right: 0,
    textAlign: "center",
    fontSize: 8,
    color: "#555",
  },
});

function Runs({ content }: { content: Inline[] }) {
  return content.map((run, index) =>
    run.href ? (
      <Link key={index} src={run.href} style={styles.link}>
        {run.text}
      </Link>
    ) : (
      <Text key={index} style={run.bold ? styles.bold : {}}>
        {run.text}
      </Text>
    ),
  );
}

function ChoiceLine({ choice }: { choice: Choice }) {
  return (
    <View style={styles.choice} wrap={false}>
      <View style={styles.checkbox}>{choice.checked && <View style={styles.checkboxMark} />}</View>
      <Text style={styles.fill}>
        <Runs content={choice.content} />
      </Text>
    </View>
  );
}

function SignatureTableRow({ row }: { row: SignatureRow }) {
  return (
    <View style={row.completedOnSigning ? [styles.row, styles.signingRow] : styles.row}>
      <View style={[styles.cell, styles.labelCell]}>
        <Text style={styles.bold}>{row.label}</Text>
        {row.hint && <Text style={styles.hint}>{row.hint}</Text>}
      </View>
      <Text style={styles.cell}>{row.party1.text}</Text>
      <Text style={styles.cell}>{row.party2.text}</Text>
    </View>
  );
}

function ClauseRow({ clause }: { clause: Clause }) {
  return (
    // Keeps a section title with at least the start of the clause after it.
    <View
      style={[styles.clause, { marginLeft: clause.depth * CLAUSE_INDENT }]}
      minPresenceAhead={clause.depth === 0 ? 40 : 0}
    >
      <Text style={styles.clauseNumber}>{clause.number}</Text>
      <Text style={styles.fill}>
        <Runs content={clause.content} />
      </Text>
    </View>
  );
}

function PageNumber() {
  return (
    <Text
      fixed
      style={styles.pageNumber}
      render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`}
    />
  );
}

export function AgreementPdf({ agreement }: { agreement: Agreement }) {
  return (
    <Document title={agreement.title} language="en-US">
      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{agreement.title}</Text>
        <Text style={styles.heading}>{agreement.introTitle}</Text>
        <Text style={styles.paragraph}>
          <Runs content={agreement.intro} />
        </Text>

        {agreement.sections.map((section) => (
          <View key={section.title}>
            <Text style={styles.heading} minPresenceAhead={30}>
              {section.title}
            </Text>
            {section.hint && <Text style={styles.hint}>{section.hint}</Text>}
            {section.paragraphs?.map((content, index) => (
              <Text key={index} style={styles.paragraph}>
                <Runs content={content} />
              </Text>
            ))}
            {section.choices?.map((choice, index) => (
              <ChoiceLine key={index} choice={choice} />
            ))}
          </View>
        ))}

        <View style={styles.signing} wrap={false}>
          <Text>{agreement.signingStatement}</Text>
          <View style={styles.table}>
            <View style={styles.row}>
              <Text style={[styles.cell, styles.labelCell]} />
              <Text style={[styles.cell, styles.bold]}>{agreement.partyHeadings[0]}</Text>
              <Text style={[styles.cell, styles.bold]}>{agreement.partyHeadings[1]}</Text>
            </View>
            {agreement.signatureRows.map((row) => (
              <SignatureTableRow key={row.label} row={row} />
            ))}
          </View>
        </View>

        <Text style={styles.attribution}>
          <Runs content={agreement.attribution} />
        </Text>
        <PageNumber />
      </Page>

      <Page size="LETTER" style={styles.page}>
        <Text style={styles.title}>{agreement.standardTerms.title}</Text>
        {agreement.standardTerms.clauses.map((clause, index) => (
          <ClauseRow key={index} clause={clause} />
        ))}
        {agreement.standardTerms.attribution && (
          <Text style={styles.attribution}>
            <Runs content={agreement.standardTerms.attribution} />
          </Text>
        )}
        <PageNumber />
      </Page>
    </Document>
  );
}
