import type { ConnectorId } from "./credentials";

/**
 * How to set up each connector, in the order a person does it. Written for an accountant setting up their own firm's
 * connection: what to get, where it is, what to type here, and how to tell it worked.
 */
export type ConnectorSetup = {
  /** What it is for, in one line. */
  summary: string;
  steps: string[];
  /** A second way to set it up, when there is one (a file export instead of a live login). */
  alternative?: string;
  /** "Connect with browser" signs in and saves the login. */
  browserSignIn: boolean;
};

export const connectorSetup: Record<ConnectorId, ConnectorSetup> = {
  quickbooks: {
    summary: "Company data from QuickBooks Online, and journals posted back after approval.",
    steps: [
      "Get your firm's QuickBooks app keys: in the Intuit Developer portal open the app, then Keys and credentials, and copy the Client ID and Client secret. Your administrator may already have them.",
      "Type the Client ID and Client secret below.",
      "Choose Connect with browser, sign in to QuickBooks and pick the company. YoraitoWork fills in the company's Realm ID and keeps the sign-in.",
      "Choose Check. It shows how long QuickBooks took to answer.",
    ],
    alternative: "For a QuickBooks test company, tick Sandbox before you connect.",
    browserSignIn: true,
  },
  gusto: {
    summary: "Employees, payrolls and payroll detail from Gusto.",
    steps: [
      "Get your firm's Gusto app keys from the Gusto developer portal: the Client ID and Client secret.",
      "Type them below, with the Gusto company's ID.",
      "Choose Connect with browser and sign in to Gusto as someone who can see payroll.",
      "Choose Check.",
    ],
    browserSignIn: true,
  },
  plaid: {
    summary: "Linked bank accounts and their transactions, through Plaid.",
    steps: [
      "In the Plaid Dashboard open Developers, then Keys, and copy the Client ID and the Secret for the environment you use.",
      "Get the access token for the client's linked bank. It is created when the client links their bank through Plaid; whoever set up your Plaid integration has it.",
      "Type the Client ID, Secret and access token below, and choose Sandbox or Production.",
      "Choose Save, then Check.",
    ],
    browserSignIn: false,
  },
  avalara: {
    summary: "Sales tax worked out by Avalara AvaTax for a proposed invoice.",
    steps: [
      "Sign in to the Avalara (AvaTax) admin console and copy your Account ID and a License key. A new license key replaces the old one, so check with whoever looks after Avalara first.",
      "Find the company code of the company you are working on in AvaTax's company settings.",
      "Type the Account ID, License key and company code below, and choose Sandbox or Production.",
      "Choose Save, then Check.",
    ],
    browserSignIn: false,
  },
  tally: {
    summary: "Masters, stock and vouchers from TallyPrime, and approved optional vouchers sent back.",
    steps: [
      "Open TallyPrime with the company loaded.",
      "In TallyPrime press F1 (Help), then Settings, then Connectivity. Set TallyPrime to act as Server (or Both) on port 9000.",
      "Below, choose Mode http, keep the address http://127.0.0.1:9000, and type the company's name exactly as TallyPrime shows it.",
      "Choose Save, then Check. TallyPrime must stay open while YoraitoWork reads from it.",
    ],
    alternative: "No live TallyPrime? Choose Mode file and give the folder of XML files exported from Tally.",
    browserSignIn: false,
  },
  businesscentral: {
    summary: "Companies, the chart of accounts, the general ledger and the trial balance from Business Central. Read only.",
    steps: [
      "Ask your Microsoft administrator for an app registration that can read Business Central: its Entra tenant, Client ID and a Client secret, and the Business Central environment name (often production).",
      "In Business Central, the administrator adds that app under Microsoft Entra Applications and gives it read permission.",
      "Type the tenant, environment, Client ID, Client secret and the company's name below.",
      "Choose Save, then Check.",
    ],
    alternative: "For a demonstration without a login, give a general ledger export file as the demo ledger instead.",
    browserSignIn: false,
  },
  google: {
    summary: "Gmail and Google Drive of the person who signs in, read only.",
    steps: [
      "Get your firm's Google app keys (an OAuth client in Google Cloud): the Client ID and Client secret.",
      "Type them below.",
      "Choose Connect with browser, sign in with the Google account to read, and allow read-only Gmail and Drive.",
      "Choose Check.",
    ],
    browserSignIn: true,
  },
  microsoft: {
    summary: "Outlook mail and OneDrive or SharePoint files of the person who signs in, read only.",
    steps: [
      "Get your firm's Microsoft app keys (an app registration in Microsoft Entra): the Client ID, a Client secret and the tenant ID.",
      "Type them below. Leave the tenant as common if your administrator did not give one.",
      "Choose Connect with browser and sign in with the Microsoft account to read.",
      "Choose Check.",
    ],
    browserSignIn: true,
  },
};
