export type FieldDefinition = {
  name: string;
  description: string;
};

// Field definitions must match fixtures/expected-fields.json exactly
export const FIELDS_BY_TYPE: Record<string, FieldDefinition[]> = {
  INVOICE: [
    { name: "invoice_number", description: "The invoice number or ID (type: string)" },
    { name: "issue_date", description: "The date the invoice was issued (type: date)" },
    { name: "due_date", description: "The payment due date (type: date)" },
    { name: "vendor_name", description: "The name of the vendor or seller (type: string)" },
    { name: "total_amount", description: "The total amount due including currency (type: money)" },
  ],
  LEASE: [
    { name: "tenant_name", description: "The name of the tenant or lessee (type: string)" },
    { name: "monthly_rent", description: "The monthly rent amount including currency (type: money)" },
    { name: "security_deposit", description: "The security deposit amount including currency (type: money)" },
    { name: "lease_start", description: "The start date of the lease (type: date)" },
    { name: "term_months", description: "The lease term length in months (type: number)" },
  ],
  MARKET_REPORT: [
    { name: "report_quarter", description: "The quarter and year of the report, e.g. Q3 2025 (type: string)" },
    { name: "market_area", description: "The geographic area or market covered (type: string)" },
    { name: "vacancy_rate", description: "The vacancy rate as a percentage (type: percent)" },
    { name: "average_rent_1br", description: "The average rent for a 1-bedroom unit including currency (type: money)" },
    { name: "year_over_year_rent_growth", description: "The year-over-year rent growth as a percentage (type: percent)" },
    { name: "median_household_income", description: "The median household income including currency (type: money)" },
  ],
};
