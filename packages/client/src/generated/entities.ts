// GENERATED from compat/*.yaml by scripts/gen-entities.mjs — do not edit by hand. Run `pnpm gen`.
import type { QboEntityBase, CustomField, EmailAddress, LinkedTxn, MemoRef, MetaData, PayrollInfo, PhysicalAddress, QboLine, Ref, TelephoneNumber, TxnTaxDetail, WebSiteAddress } from "../types.js";

export interface Account extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  ParentRef?: Ref;
  AcctNum?: string;
  Description?: string;
  AccountType?: string;
  AccountSubType?: string;
  FullyQualifiedName?: string;
  SubAccount?: unknown;
  CurrentBalance?: number;
  CurrentBalanceWithSubAccounts?: unknown;
  Classification?: unknown;
  CustomField?: CustomField[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
}

export interface Bill extends QboEntityBase {
  VendorRef?: Ref;
  TxnDate?: string;
  DueDate?: string;
  DocNumber?: string;
  SalesTermRef?: Ref;
  PrivateNote?: string;
  Line?: QboLine[];
  TotalAmt?: number;
  Balance?: number;
  CustomField?: CustomField[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
  LinkedTxn?: LinkedTxn[];
}

export interface BillPayment extends QboEntityBase {
  PayType?: string;
  VendorRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  PrivateNote?: string;
  TotalAmt?: number;
  CheckPayment?: unknown;
  CreditCardPayment?: unknown;
  PrintStatus?: string;
  Line?: QboLine[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  APAccountRef?: Ref;
  HomeTotalAmt?: number;
}

export interface Budget extends QboEntityBase {
  Name?: string;
  StartDate?: string;
  EndDate?: string;
  BudgetType?: string;
  BudgetEntryType?: string;
  Active?: boolean;
  BudgetDetail?: unknown;
}

export interface Class extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  ParentRef?: Ref;
  FullyQualifiedName?: string;
  SubClass?: unknown;
}

export interface CompanyCurrency extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  Code?: unknown;
}

export interface CompanyInfo extends QboEntityBase {
  CompanyName?: string;
  LegalName?: string;
  CompanyAddr?: PhysicalAddress;
  CustomerCommunicationAddr?: PhysicalAddress;
  LegalAddr?: PhysicalAddress;
  PrimaryPhone?: TelephoneNumber;
  Email?: unknown;
  FiscalYearStartMonth?: unknown;
  WebAddr?: WebSiteAddress;
  CustomerCommunicationEmailAddr?: EmailAddress;
  NameValue?: string;
  Country?: unknown;
}

export interface CreditMemo extends QboEntityBase {
  CustomerRef?: Ref;
  ClassRef?: Ref;
  TxnDate?: string;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeBalance?: number;
  DocNumber?: string;
  BillAddr?: PhysicalAddress;
  ShipAddr?: PhysicalAddress;
  PONumber?: string;
  SalesTermRef?: Ref;
  DueDate?: string;
  PrivateNote?: string;
  CustomField?: CustomField[];
  CustomerMemo?: MemoRef;
  ProjectRef?: Ref;
  EmailStatus?: string;
  PrintStatus?: string;
  BillEmail?: EmailAddress;
  Line?: QboLine[];
  TxnTaxDetail?: TxnTaxDetail;
  LinkedTxn?: LinkedTxn[];
  TotalAmt?: number;
  Balance?: number;
  RemainingCredit?: unknown;
  ApplyTaxAfterDiscount?: boolean;
}

export interface Customer extends QboEntityBase {
  DisplayName?: string;
  CompanyName?: string;
  Title?: string;
  GivenName?: string;
  MiddleName?: string;
  FamilyName?: string;
  PrimaryEmailAddr?: EmailAddress;
  PrimaryPhone?: TelephoneNumber;
  AlternatePhone?: TelephoneNumber;
  Fax?: TelephoneNumber;
  BillAddr?: PhysicalAddress;
  ShipAddr?: PhysicalAddress;
  Notes?: unknown;
  Active?: boolean;
  ParentRef?: Ref;
  SalesTermRef?: Ref;
  CustomerTypeRef?: Ref;
  DefaultTaxCodeRef?: Ref;
  AcctNum?: string;
  Balance?: number;
  BalanceWithJobs?: number;
  FullyQualifiedName?: string;
  Job?: unknown;
  IsProject?: boolean;
  CustomField?: CustomField[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  PreferredPaymentMethodRef?: Ref;
}

export interface CustomerType extends QboEntityBase {
  Name?: string;
  Active?: boolean;
}

export interface Deposit extends QboEntityBase {
  DepositToAccountRef?: Ref;
  TxnDate?: string;
  PrivateNote?: string;
  Line?: QboLine[];
  CashBack?: unknown;
  TotalAmt?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
}

export interface Employee extends QboEntityBase {
  GivenName?: string;
  MiddleName?: string;
  FamilyName?: string;
  Suffix?: string;
  DisplayName?: string;
  PrintOnCheckName?: string;
  Active?: boolean;
  PrimaryPhone?: TelephoneNumber;
  Mobile?: TelephoneNumber;
  PrimaryEmailAddr?: EmailAddress;
  PrimaryAddr?: PhysicalAddress;
  HiredDate?: string;
  ReleasedDate?: string;
  BirthDate?: string;
  Gender?: unknown;
  SSN?: unknown;
  CustomField?: CustomField[];
  EmployeeNumber?: string;
  TargetBonus?: unknown;
  PayrollInfo?: PayrollInfo;
}

export interface Estimate extends QboEntityBase {
  CustomerRef?: Ref;
  ClassRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  BillAddr?: PhysicalAddress;
  ShipAddr?: PhysicalAddress;
  PONumber?: string;
  SalesTermRef?: Ref;
  DueDate?: string;
  ExpirationDate?: string;
  TxnStatus?: string;
  PrivateNote?: string;
  CustomerMemo?: MemoRef;
  ProjectRef?: Ref;
  EmailStatus?: string;
  BillEmail?: EmailAddress;
  Line?: QboLine[];
  TxnTaxDetail?: TxnTaxDetail;
  LinkedTxn?: LinkedTxn[];
  CustomField?: CustomField[];
  TotalAmt?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
  ApplyTaxAfterDiscount?: boolean;
}

export interface ExchangeRate extends QboEntityBase {
  SourceCurrencyCode?: unknown;
  Rate?: number;
  AsOfDate?: string;
  TargetCurrencyCode?: unknown;
}

export interface InventoryAdjustment extends QboEntityBase {
  AdjustAccountRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  PrivateNote?: string;
  Line?: QboLine[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
}

export interface Invoice extends QboEntityBase {
  CustomerRef?: Ref;
  ClassRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  BillAddr?: PhysicalAddress;
  ShipAddr?: PhysicalAddress;
  ShipDate?: string;
  ShipMethodRef?: Ref;
  PONumber?: string;
  SalesTermRef?: Ref;
  DueDate?: string;
  PrivateNote?: string;
  CustomerMemo?: MemoRef;
  ProjectRef?: Ref;
  EmailStatus?: string;
  PrintStatus?: string;
  BillEmail?: EmailAddress;
  Line?: QboLine[];
  TxnTaxDetail?: TxnTaxDetail;
  LinkedTxn?: LinkedTxn[];
  CustomField?: CustomField[];
  TotalAmt?: number;
  Balance?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeBalance?: number;
  ApplyTaxAfterDiscount?: boolean;
}

export interface Item extends QboEntityBase {
  Name?: string;
  FullyQualifiedName?: string;
  Active?: boolean;
  Type?: string;
  DesktopItemType?: string;
  ItemGroupDetail?: unknown;
  PrintGroupedItems?: unknown;
  ItemAssemblyDetail?: unknown;
  DiscountPercent?: number;
  DepositToAccountRef?: Ref;
  PaymentMethodRef?: Ref;
  TaxRate?: number;
  AgencyRef?: Ref;
  TaxRateRefs?: unknown;
  PurchaseDate?: string;
  AcquiredAs?: unknown;
  VendorOrPayeeName?: string;
  Location?: unknown;
  SerialNumber?: string;
  Description?: string;
  UnitPrice?: number;
  Sku?: unknown;
  TrackQtyOnHand?: boolean;
  QtyOnHand?: unknown;
  InvStartDate?: string;
  IncomeAccountRef?: Ref;
  ExpenseAccountRef?: Ref;
  AssetAccountRef?: Ref;
  PurchaseDesc?: unknown;
  PurchaseCost?: unknown;
  PrefVendorRef?: Ref;
  ParentRef?: Ref;
  SubItem?: boolean;
  ClassRef?: Ref;
  SalesTaxCodeRef?: Ref;
  Taxable?: boolean;
  CustomField?: CustomField[];
}

export interface JournalEntry extends QboEntityBase {
  TxnDate?: string;
  DocNumber?: string;
  PrivateNote?: string;
  Adjustment?: unknown;
  Line?: QboLine[];
  TotalAmt?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
}

export interface Paycheck extends QboEntityBase {
  MetaData?: MetaData;
  TxnDate?: string;
  DocNumber?: string;
  EmployeeRef?: Ref;
  BankAccountRef?: Ref;
  NetPay?: number;
}

export interface Payment extends QboEntityBase {
  CustomerRef?: Ref;
  ARAccountRef?: Ref;
  TxnDate?: string;
  PaymentRefNum?: string;
  TotalAmt?: number;
  PaymentMethodRef?: Ref;
  PrivateNote?: string;
  DepositToAccountRef?: Ref;
  Line?: QboLine[];
  UnappliedAmt?: number;
  CustomField?: CustomField[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
  ProcessPayment?: unknown;
}

export interface PaymentMethod extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  Type?: string;
}

export interface PayrollItemWage extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  WageType?: string;
  ExpenseAccountRef?: Ref;
}

export interface Preferences extends QboEntityBase {
  AccountingInfoPrefs?: unknown;
  CurrencyPrefs?: unknown;
  TimeTrackingPrefs?: unknown;
  TaxPrefs?: unknown;
  SalesFormsPrefs?: unknown;
  VendorAndPurchasesPrefs?: unknown;
  ReportPrefs?: unknown;
  ProductAndServicesPrefs?: unknown;
}

export interface Purchase extends QboEntityBase {
  PaymentType?: string;
  Credit?: unknown;
  AccountRef?: Ref;
  EntityRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  PrivateNote?: string;
  PrintStatus?: string;
  Line?: QboLine[];
  TotalAmt?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
}

export interface PurchaseOrder extends QboEntityBase {
  VendorRef?: Ref;
  ClassRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  VendorAddr?: PhysicalAddress;
  ShipAddr?: PhysicalAddress;
  DueDate?: string;
  ExpectedDate?: string;
  ShipMethodRef?: Ref;
  PrivateNote?: string;
  CustomField?: CustomField[];
  Line?: QboLine[];
  LinkedTxn?: LinkedTxn[];
  TotalAmt?: number;
  POStatus?: string;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
}

export interface RefundReceipt extends QboEntityBase {
  CustomerRef?: Ref;
  DepositToAccountRef?: Ref;
  PaymentMethodRef?: Ref;
  RefundMethod?: string;
  ARAccountRef?: Ref;
  PrintStatus?: string;
  BillEmail?: EmailAddress;
  ApplyTaxAfterDiscount?: boolean;
  TxnDate?: string;
  DocNumber?: string;
  PrivateNote?: string;
  Line?: QboLine[];
  TotalAmt?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
}

export interface SalesReceipt extends QboEntityBase {
  CustomerRef?: Ref;
  ClassRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  BillAddr?: PhysicalAddress;
  ShipAddr?: PhysicalAddress;
  ShipDate?: string;
  ShipMethodRef?: Ref;
  PrivateNote?: string;
  DepositToAccountRef?: Ref;
  CustomerMemo?: MemoRef;
  ProjectRef?: Ref;
  EmailStatus?: string;
  PrintStatus?: string;
  BillEmail?: EmailAddress;
  Line?: QboLine[];
  TxnTaxDetail?: TxnTaxDetail;
  LinkedTxn?: LinkedTxn[];
  CustomField?: CustomField[];
  TotalAmt?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
  ApplyTaxAfterDiscount?: boolean;
}

export interface TaxAgency extends QboEntityBase {
  DisplayName?: string;
  Active?: boolean;
}

export interface TaxCode extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  Description?: string;
  Taxable?: boolean;
}

export interface TaxPayment extends QboEntityBase {
  PaymentDate?: string;
  PaymentAmount?: number;
  PaymentAccountRef?: Ref;
  Description?: string;
  Refund?: unknown;
}

export interface TaxRate extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  RateValue?: string;
  Description?: string;
  AgencyRef?: Ref;
}

export interface Term extends QboEntityBase {
  Name?: string;
  Active?: boolean;
  Type?: string;
  DueDays?: unknown;
  DiscountDays?: unknown;
  DiscountPercent?: number;
  DayOfMonthDue?: unknown;
  DueNextMonthDays?: unknown;
  DiscountDayOfMonth?: unknown;
}

export interface TimeActivity extends QboEntityBase {
  TxnDate?: string;
  NameOf?: unknown;
  EmployeeRef?: Ref;
  VendorRef?: Ref;
  CustomerRef?: Ref;
  ItemRef?: Ref;
  ClassRef?: Ref;
  Description?: string;
  BillableStatus?: string;
  Hours?: unknown;
  Minutes?: unknown;
  StartTime?: string;
  EndTime?: string;
  BreakHours?: unknown;
  BreakMinutes?: unknown;
  HourlyRate?: number;
  CostRate?: number;
  Taxable?: boolean;
  CustomField?: CustomField[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  PayrollItemRef?: Ref;
}

export interface Transfer extends QboEntityBase {
  FromAccountRef?: Ref;
  ToAccountRef?: Ref;
  Amount?: number;
  TxnDate?: string;
  PrivateNote?: string;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
}

export interface Vendor extends QboEntityBase {
  DisplayName?: string;
  Active?: boolean;
  CompanyName?: string;
  Title?: string;
  GivenName?: string;
  MiddleName?: string;
  FamilyName?: string;
  PrintOnCheckName?: string;
  BillAddr?: PhysicalAddress;
  PrimaryPhone?: TelephoneNumber;
  AlternatePhone?: TelephoneNumber;
  Fax?: TelephoneNumber;
  PrimaryEmailAddr?: EmailAddress;
  TaxIdentifier?: unknown;
  Vendor1099?: unknown;
  AcctNum?: string;
  TermRef?: Ref;
  Balance?: number;
  CustomField?: CustomField[];
  CurrencyRef?: Ref;
  ExchangeRate?: number;
}

export interface VendorCredit extends QboEntityBase {
  VendorRef?: Ref;
  APAccountRef?: Ref;
  TxnDate?: string;
  DocNumber?: string;
  PrivateNote?: string;
  Line?: QboLine[];
  TotalAmt?: number;
  Balance?: number;
  CurrencyRef?: Ref;
  ExchangeRate?: number;
  HomeTotalAmt?: number;
}

export const ENTITIES = {
  Account: { name: "Account", accessor: "account", urlPath: "account", read: "full", write: "full", singleton: false, voidable: false },
  Bill: { name: "Bill", accessor: "bill", urlPath: "bill", read: "full", write: "full", singleton: false, voidable: true },
  BillPayment: { name: "BillPayment", accessor: "billPayment", urlPath: "billpayment", read: "full", write: "partial", singleton: false, voidable: true },
  Budget: { name: "Budget", accessor: "budget", urlPath: "budget", read: "partial", write: "none", singleton: false, voidable: false },
  Class: { name: "Class", accessor: "class", urlPath: "class", read: "full", write: "full", singleton: false, voidable: false },
  CompanyCurrency: { name: "CompanyCurrency", accessor: "companyCurrency", urlPath: "companycurrency", read: "full", write: "partial", singleton: false, voidable: false },
  CompanyInfo: { name: "CompanyInfo", accessor: "companyInfo", urlPath: "companyinfo", read: "full", write: "none", singleton: true, voidable: false },
  CreditMemo: { name: "CreditMemo", accessor: "creditMemo", urlPath: "creditmemo", read: "full", write: "partial", singleton: false, voidable: true },
  Customer: { name: "Customer", accessor: "customer", urlPath: "customer", read: "full", write: "full", singleton: false, voidable: false },
  CustomerType: { name: "CustomerType", accessor: "customerType", urlPath: "customertype", read: "full", write: "none", singleton: false, voidable: false },
  Deposit: { name: "Deposit", accessor: "deposit", urlPath: "deposit", read: "full", write: "partial", singleton: false, voidable: true },
  Employee: { name: "Employee", accessor: "employee", urlPath: "employee", read: "full", write: "partial", singleton: false, voidable: false },
  Estimate: { name: "Estimate", accessor: "estimate", urlPath: "estimate", read: "full", write: "partial", singleton: false, voidable: false },
  ExchangeRate: { name: "ExchangeRate", accessor: "exchangeRate", urlPath: "exchangerate", read: "partial", write: "none", singleton: false, voidable: false },
  InventoryAdjustment: { name: "InventoryAdjustment", accessor: "inventoryAdjustment", urlPath: "inventoryadjustment", read: "full", write: "partial", singleton: false, voidable: true },
  Invoice: { name: "Invoice", accessor: "invoice", urlPath: "invoice", read: "full", write: "partial", singleton: false, voidable: true },
  Item: { name: "Item", accessor: "item", urlPath: "item", read: "partial", write: "partial", singleton: false, voidable: false },
  JournalEntry: { name: "JournalEntry", accessor: "journalEntry", urlPath: "journalentry", read: "full", write: "partial", singleton: false, voidable: true },
  Paycheck: { name: "Paycheck", accessor: "paycheck", urlPath: "paycheck", read: "partial", write: "none", singleton: false, voidable: false },
  Payment: { name: "Payment", accessor: "payment", urlPath: "payment", read: "full", write: "partial", singleton: false, voidable: false },
  PaymentMethod: { name: "PaymentMethod", accessor: "paymentMethod", urlPath: "paymentmethod", read: "full", write: "partial", singleton: false, voidable: false },
  PayrollItemWage: { name: "PayrollItemWage", accessor: "payrollItemWage", urlPath: "payrollitemwage", read: "full", write: "none", singleton: false, voidable: false },
  Preferences: { name: "Preferences", accessor: "preferences", urlPath: "preferences", read: "partial", write: "none", singleton: true, voidable: false },
  Purchase: { name: "Purchase", accessor: "purchase", urlPath: "purchase", read: "full", write: "partial", singleton: false, voidable: true },
  PurchaseOrder: { name: "PurchaseOrder", accessor: "purchaseOrder", urlPath: "purchaseorder", read: "full", write: "partial", singleton: false, voidable: false },
  RefundReceipt: { name: "RefundReceipt", accessor: "refundReceipt", urlPath: "refundreceipt", read: "partial", write: "partial", singleton: false, voidable: false },
  SalesReceipt: { name: "SalesReceipt", accessor: "salesReceipt", urlPath: "salesreceipt", read: "full", write: "partial", singleton: false, voidable: true },
  TaxAgency: { name: "TaxAgency", accessor: "taxAgency", urlPath: "taxagency", read: "full", write: "none", singleton: false, voidable: false },
  TaxCode: { name: "TaxCode", accessor: "taxCode", urlPath: "taxcode", read: "full", write: "full", singleton: false, voidable: false },
  TaxPayment: { name: "TaxPayment", accessor: "taxPayment", urlPath: "taxpayment", read: "partial", write: "none", singleton: false, voidable: false },
  TaxRate: { name: "TaxRate", accessor: "taxRate", urlPath: "taxrate", read: "full", write: "partial", singleton: false, voidable: false },
  Term: { name: "Term", accessor: "term", urlPath: "term", read: "full", write: "partial", singleton: false, voidable: false },
  TimeActivity: { name: "TimeActivity", accessor: "timeActivity", urlPath: "timeactivity", read: "full", write: "partial", singleton: false, voidable: false },
  Transfer: { name: "Transfer", accessor: "transfer", urlPath: "transfer", read: "full", write: "full", singleton: false, voidable: false },
  Vendor: { name: "Vendor", accessor: "vendor", urlPath: "vendor", read: "full", write: "full", singleton: false, voidable: false },
  VendorCredit: { name: "VendorCredit", accessor: "vendorCredit", urlPath: "vendorcredit", read: "full", write: "full", singleton: false, voidable: true },
} as const;

export type EntityName = keyof typeof ENTITIES;

export interface EntityTypeMap {
  Account: Account;
  Bill: Bill;
  BillPayment: BillPayment;
  Budget: Budget;
  Class: Class;
  CompanyCurrency: CompanyCurrency;
  CompanyInfo: CompanyInfo;
  CreditMemo: CreditMemo;
  Customer: Customer;
  CustomerType: CustomerType;
  Deposit: Deposit;
  Employee: Employee;
  Estimate: Estimate;
  ExchangeRate: ExchangeRate;
  InventoryAdjustment: InventoryAdjustment;
  Invoice: Invoice;
  Item: Item;
  JournalEntry: JournalEntry;
  Paycheck: Paycheck;
  Payment: Payment;
  PaymentMethod: PaymentMethod;
  PayrollItemWage: PayrollItemWage;
  Preferences: Preferences;
  Purchase: Purchase;
  PurchaseOrder: PurchaseOrder;
  RefundReceipt: RefundReceipt;
  SalesReceipt: SalesReceipt;
  TaxAgency: TaxAgency;
  TaxCode: TaxCode;
  TaxPayment: TaxPayment;
  TaxRate: TaxRate;
  Term: Term;
  TimeActivity: TimeActivity;
  Transfer: Transfer;
  Vendor: Vendor;
  VendorCredit: VendorCredit;
}

export type WritableEntityName =
  | "Account"
  | "Bill"
  | "BillPayment"
  | "Class"
  | "CompanyCurrency"
  | "CreditMemo"
  | "Customer"
  | "Deposit"
  | "Employee"
  | "Estimate"
  | "InventoryAdjustment"
  | "Invoice"
  | "Item"
  | "JournalEntry"
  | "Payment"
  | "PaymentMethod"
  | "Purchase"
  | "PurchaseOrder"
  | "RefundReceipt"
  | "SalesReceipt"
  | "TaxCode"
  | "TaxRate"
  | "Term"
  | "TimeActivity"
  | "Transfer"
  | "Vendor"
  | "VendorCredit";

export type VoidableEntityName =
  | "Bill"
  | "BillPayment"
  | "CreditMemo"
  | "Deposit"
  | "InventoryAdjustment"
  | "Invoice"
  | "JournalEntry"
  | "Purchase"
  | "SalesReceipt"
  | "VendorCredit";

export type SingletonEntityName = "CompanyInfo" | "Preferences";
