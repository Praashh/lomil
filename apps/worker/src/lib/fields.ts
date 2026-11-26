export type FieldDefinition = {
  name: string;
  description: string;
};

export const FIELDS_BY_TYPE: Record<string, FieldDefinition[]> = {
  INVOICE: [
    { name: "invoice_number", description: "The invoice number or ID" },
    { name: "issue_date", description: "The date the invoice was issued" },
    { name: "due_date", description: "The payment due date" },
    { name: "total_amount", description: "The total amount due including currency" },
    { name: "vendor_name", description: "The name of the vendor or seller" },
  ],
  LEASE: [
    { name: "tenant_name", description: "The name of the tenant or lessee" },
    { name: "landlord_name", description: "The name of the landlord or lessor" },
    { name: "lease_start_date", description: "The start date of the lease" },
    { name: "lease_end_date", description: "The end date of the lease" },
    { name: "monthly_rent", description: "The monthly rent amount including currency" },
  ],
  MARKET_REPORT: [
    { name: "report_title", description: "The title of the market report" },
    { name: "report_date", description: "The date or period of the report" },
    { name: "market_size", description: "The total market size or valuation" },
    { name: "growth_rate", description: "The market growth rate (CAGR or YoY)" },
    { name: "key_players", description: "Major companies or key players mentioned" },
    { name: "forecast_period", description: "The forecast or projection time period" },
  ],
};
