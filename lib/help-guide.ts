export type HelpBlock =
  | { type: "p"; text: string }
  | { type: "ul"; items: string[] };

export type HelpSection = {
  id: string;
  title: string;
  blocks: HelpBlock[];
};

export const helpGuide: HelpSection[] = [
  {
    id: "sign-in",
    title: "Signing in and user roles",
    blocks: [
      {
        type: "p",
        text: "Office staff sign in at the office sign-in page with an email address and a password. The button is Sign in. A wrong password shows Sign-in failed. Check your details or try again later. After 10 failed tries in 10 minutes, that address and network have to wait before trying again.",
      },
      {
        type: "p",
        text: "After you sign in, the dashboard is the first page. Use the menu to open Clients, Quotes, Invoices, Schedules, Hours, and Help. Admins also see Employees, Payroll, and Settings. Open Help any time for the steps on each page.",
      },
      {
        type: "p",
        text: "Three roles are used. Admin can open every office page, including Employees, Payroll, and Settings. Manager can open the dashboard, clients, service agreements, quotes, invoices, schedules, and hours. Manager does not see Employees, Payroll, or Settings. Crew does not use the office menu. Crew signs in at the crew page with a phone number and a PIN.",
      },
      {
        type: "p",
        text: "Logins are managed on the employee record. Open Employees, choose the person, and use these fields:",
      },
      {
        type: "ul",
        items: [
          "Office login is Login Enabled. Set it to yes before that person can sign in to the office. Set it to no to turn the office login off without deleting the person. You can save yes before a password is set.",
          "Login role is Admin, Manager, or Crew. Admin and Manager use the office sign-in page. A Crew role sent through the office sign-in page is taken to the crew page.",
          "New office password sets the office password. Leave it blank and press Save employee to keep the current password.",
          "Create password link is on the employee page for an Active person who has an email and a login role. Press it, then Copy link, and send that one-time link by text or email. The person opens the link, types a new password twice, and presses Save password. The link expires in 48 hours and works once. A new link cancels any unused link from before. Use this when you invite someone, or when they need a new password and email is not connected.",
          "Crew PIN is the 4 to 6 digit PIN for the crew page. The phone number on the employee must match what they type, in the form 334-246-1179. Clear PIN set to yes removes the PIN when you press Save employee.",
        ],
      },
      {
        type: "p",
        text: "Status Active is required for sign-in. An Inactive employee cannot sign in. Press Sign out in the menu when you are finished. The office session lasts about 8 hours.",
      },
    ],
  },
  {
    id: "clients",
    title: "Clients and access notes",
    blocks: [
      {
        type: "p",
        text: "Open Clients and press Add client. Fill in Client name and Status. Status can be Lead, Active, Paused, or Ended. Contact name, Email, and Phone are optional. Phone numbers use the form 334-246-1179. Service address is the place the crew cleans. Billing address is kept on the client record. Press Save client.",
      },
      {
        type: "p",
        text: "Access notes are for door codes, alarm codes, keys, and pets. Crew can read access notes on the job. Access notes are never printed on a quote or an invoice. Notes are for the office and stay off the customer document.",
      },
      {
        type: "p",
        text: "Open a client to see agreements, quotes, and invoices for that person. Press Edit client to change the record. From the client page you can press Add agreement, Add quote, or Add invoice. The client list has Search, Status, and Filter.",
      },
    ],
  },
  {
    id: "quotes",
    title: "Quotes",
    blocks: [
      {
        type: "p",
        text: "Open Quotes and press Add quote. Choose a client, enter a Quote title, Issue date, and Valid until. Set the Tax rate and the Proposed billing frequency. Weekly, Every 2 Weeks, Monthly, and Quarterly are the choices. Add each line with a description, quantity, and unit price. Press + Add line for another line, or Remove to drop one. Notes are optional. Press Save draft.",
      },
      {
        type: "p",
        text: "A draft can be changed with Edit draft, then Save changes. Add at least one line before sending. The client needs an email address on the client record when you want the quote emailed.",
      },
      {
        type: "ul",
        items: [
          "Send quote emails the quote and marks it Sent. The customer gets a link and a PDF.",
          "Email not connected: Mark as sent is the button when email is not connected. It marks the quote Sent and does not email the customer. Connect email in Settings when you want real email.",
          "Copy link copies the customer link. Customers can open the link after you send the quote.",
          "Download PDF saves a copy of the quote.",
          "Void quote marks the quote Void. That cannot be undone from the office.",
        ],
      },
      {
        type: "p",
        text: "On the customer page, a sent quote that is still inside Valid until shows Accept quote and Decline quote. Those choices are final. After Valid until, the quote shows Expired and the customer can no longer accept it. An accepted quote shows Convert to service agreement. Choose the pricing mode, billing frequency, service days, start date, and next invoice date. Check the lines that should become checklist tasks and set How often for each one. Press Create agreement. After that, Open service agreement takes you to the new agreement.",
      },
    ],
  },
  {
    id: "agreements",
    title: "Service agreements and pricing",
    blocks: [
      {
        type: "p",
        text: "Open Service agreements and press Add agreement, or convert an accepted quote. Set the Agreement name, Client, and Status. Status can be Active, Paused, or Ended. Only Active agreements are used when you generate a week or when the daily job creates invoices.",
      },
      {
        type: "p",
        text: "Pricing mode controls how Price is billed.",
      },
      {
        type: "ul",
        items: [
          "Flat per period uses Price as the charge for the whole billing period. One invoice line covers that period.",
          "Per visit uses Price as the rate for each service day in that period. Cancelled visits in the period are left off the line.",
        ],
      },
      {
        type: "p",
        text: "Billing frequency is Weekly, Every 2 Weeks, Monthly, or Quarterly. Set Start date, Next invoice date, and an End date when the work should stop. End date can be left blank. Check the Service days the crew should visit. The service checklist is the task list. Each task has a description, an Area, and How often: Every Visit, Weekly, Every 2 Weeks, Monthly, Quarterly, or As Needed. Use Move up and Move down to order the list. Press + Add task for another row. Press Save agreement.",
      },
      {
        type: "p",
        text: "The agreement page shows the pricing mode, the price, the frequency, and the expected visits for the current period. Press Edit agreement to change it. The daily job creates one invoice per agreement and billing period, starting from Next invoice date. It does not create a second invoice for a period that already exists.",
      },
    ],
  },
  {
    id: "invoices",
    title: "Invoices, payments, and payment links",
    blocks: [
      {
        type: "p",
        text: "Open Invoices and press Add invoice, or let the daily job create one from an active agreement. Choose the client, Issue date, and Due date. Set the Tax rate. Add line items the same way you do on a quote. You can paste a Payment link URL while you are still editing. Press Save draft.",
      },
      {
        type: "p",
        text: "Edit draft and Save changes work only while the invoice is a Draft. Send invoice emails it when email is connected. Email not connected: Mark as sent marks it Sent without an email. The customer needs an email address, and the invoice needs at least one line, before a real send. Copy link and Download PDF work the same way they do on quotes. Void invoice cannot be undone from the office.",
      },
      {
        type: "p",
        text: "After the invoice is sent, use Payment link URL and Save payment link when you have a link the customer can pay. Pay online appears on the invoice when a link is saved and a balance remains. The customer page shows the same pay link.",
      },
      {
        type: "p",
        text: "Record payment is available when the invoice is Sent, Overdue, or Partially Paid and there is still a balance. Enter Amount received, Payment date, and Payment method. Methods are Cash, Check, Card, Bank Transfer, and Other. A payment smaller than the balance sets the status to Partially Paid. Paying the rest of the balance sets it to Paid. Payment history lists each payment under the invoice. Totals on the screen and on the PDF come from the lines, the tax rate, and the amount paid.",
      },
      {
        type: "p",
        text: "An unpaid or partly paid sent invoice becomes Overdue the day after the due date. The daily job can email a reminder about once a week when email can send. Paid and Void invoices are left out of that. If Automatically email recurring invoices is off, or email is not connected, the daily job still creates the draft and moves the agreement forward, and it leaves the invoice for you to send.",
      },
    ],
  },
  {
    id: "schedules",
    title: "Schedules, time off, and covering cleaners",
    blocks: [
      {
        type: "p",
        text: "Open Schedules. The week runs Monday through Sunday. Previous week, Today, and Next week move the calendar. Group by employee or Group by day changes the grid. List switches to a list, and Week grid switches back. Add shift opens a blank shift.",
      },
      {
        type: "p",
        text: "Generate week from agreements adds a published shift on each service day of each Active agreement that does not already have a shift that day. New shifts start at 9:00 and end at 11:00 in the business time zone. They are not assigned to a cleaner until you edit them. Running it again does not duplicate a day that already has a shift for that agreement.",
      },
      {
        type: "p",
        text: "Click a shift on the week grid to open it. You can also open it from the list. Set Assigned cleaner, Client, Agreement, Date, Status, and the start and end times. Status can be Draft, Published, Completed, Cancelled, or Out. Press Save shift.",
      },
      {
        type: "p",
        text: "To mark someone out unpaid, open the shift, check Mark cleaner out for this shift, and choose an Out reason: Sick, No-Show, Personal, or Other. Out shifts are not paid. Choose a Covering cleaner when someone else will do the visit, then press Save shift. The visit is copied onto that cleaner's schedule for the same client, agreement, date, and time, with a covering note. It shows on their week and counts toward their pay when the shift is completed. The original cleaner stays marked Out.",
      },
    ],
  },
  {
    id: "time",
    title: "Time entries and the crew portal",
    blocks: [
      {
        type: "p",
        text: "Hours is the office list of time entries. Press Log hours to add one. Choose the employee, client, and date. Enter a start and end, or type the hours. You can set a pay rate on that entry. Check Approved for payroll when it is ready, then press Save hours. This week, Last week, Last 14 days, and This month jump to common ranges. Start, End, Employee, and Show filter the list. Approve all hours approves every finished entry in the range that is not approved yet. An entry needs a clock out or a number of hours before that button includes it.",
      },
      {
        type: "p",
        text: "Crew use the crew page, not the office menu. They sign in with the phone number from their employee record, written like 334-246-1179, and the Crew PIN. The button is Sign in. The page lists today's jobs. Each job shows the client, the service address, and Access notes. Clock in starts the time entry. Clock out finishes it. Check the tasks and press Save checklist. Choose a photo and press Upload photo when you need a picture of the job. Sign out leaves the crew page. A job marked Covering is a visit they picked up for someone who is out.",
      },
    ],
  },
  {
    id: "payroll",
    title: "Payroll",
    blocks: [
      {
        type: "p",
        text: "Payroll is for Admins. Set each person's Pay type and Pay rate on the employee record, then press Save employee. Pay types are Hourly, Per Cleaning, Daily, and Salary. Open Payroll and choose the dates with This week, Last week, Last 14 days, This month, or Start and End plus Show. Weeks run Monday through Sunday.",
      },
      {
        type: "ul",
        items: [
          "Hourly pay uses approved hours only. Hours that are not approved show on the row and are not paid. Time over 40 hours in a Monday through Sunday week is paid at 1.5 times the rate. If a time entry has its own pay rate, that rate is used.",
          "Per Cleaning pays the rate for each completed shift in the period, including a shift the person covered. Out shifts are not paid.",
          "Daily pays the rate for each day worked and skips days marked out.",
          "Salary pays the rate for the pay period. Check Prorate salary for out days and press Apply when out days should reduce that salary.",
        ],
      },
      {
        type: "p",
        text: "Approve all hours on the payroll page approves finished time entries in the range. Download payroll CSV saves the summary. Download CSV with details adds the rows behind the totals. The table shows regular hours, overtime hours, shifts, days worked, days out, and gross pay.",
      },
    ],
  },
  {
    id: "settings",
    title: "Settings and connecting email",
    blocks: [
      {
        type: "p",
        text: "Settings is for Admins. Business name, Phone, Email, Website, brand color, Invoice prefix, Default payment terms, and Default tax rate are saved with Save settings. Phone numbers use the form 334-246-1179. Customer documents show the business name, phone, email, and website. They do not show a business street address.",
      },
      {
        type: "p",
        text: "Connect email starts with Sign in with Microsoft. Use the business mailbox info@cleaninglagrange.com. The office keeps an encrypted sign-in on the server and renews it automatically. Settings shows the connected address. Disconnect removes it. If Microsoft sign-in expires, the page says to press Sign in with Microsoft again.",
      },
      {
        type: "p",
        text: "Other email / SMTP is the backup. Choose a mailbox type, then press Test & save:",
      },
      {
        type: "ul",
        items: [
          "GoDaddy Microsoft 365 uses outgoing mail smtp.office365.com, port 587, STARTTLS. Incoming mail is outlook.office365.com, port 993. Microsoft is retiring this kind of password login, and GoDaddy often leaves it turned off.",
          "GoDaddy Workspace Email uses outgoing mail smtpout.secureserver.net, port 465, SSL. Incoming mail is imap.secureserver.net, port 993.",
          "Other / custom lets you type the outgoing host, port, and security. Security is STARTTLS, SSL, or None.",
        ],
      },
      {
        type: "p",
        text: "For SMTP, enter the From name, the Email address, and the mailbox Password. Test & save checks the outgoing login and sends a test message to that same address. If a Microsoft 365 mailbox is rejected, SMTP AUTH may need to be turned on for that mailbox in the Microsoft 365 admin center. The password is encrypted and is not shown again. After email is connected, quotes, invoices, and help questions send from that address. Email not connected: Mark as sent is shown only when nothing can send.",
      },
      {
        type: "p",
        text: "Automatically email recurring invoices is off until you turn it on and press Save invoicing. Leave it off until a test invoice looks right. The daily job still creates one draft per agreement and period. It emails that draft only when this is on and email is connected. A second run does not email the same agreement and period again.",
      },
    ],
  },
  {
    id: "dashboard",
    title: "Dashboard",
    blocks: [
      {
        type: "p",
        text: "The dashboard is the first office page. The counts are:",
      },
      {
        type: "ul",
        items: [
          "Today's shifts counts shifts scheduled today, other than cancelled ones. Open a row to see that shift.",
          "Unapproved hours counts time entries that have a clock in and are not approved.",
          "Uncovered shifts counts Out shifts that do not have a covering cleaner yet.",
          "Collected this month adds payments dated this month.",
          "Active clients counts clients whose status is Active.",
          "Unpaid balance adds the balance on Sent, Overdue, and Partially Paid invoices. Drafts are not included.",
          "Overdue invoices counts unpaid invoices that are past the due date.",
          "Next 7 days counts agreement billing dates from today through the following six days. The list under the counts is Invoices going out in the next 7 days.",
          "Open quotes counts quotes that are Sent and still inside Valid until.",
        ],
      },
      {
        type: "p",
        text: "Below the counts you will also see Today's shifts, Uncovered shifts, Overdue invoices, and Open quotes. Use those lists to jump into the record.",
      },
    ],
  },
];

export const crewHelp = [
  "Sign in with the phone number on your employee record, written like 334-246-1179, and your 4 to 6 digit PIN. The office sets the phone and the PIN under Employees.",
  "After you sign in, today's jobs are listed. Each job shows the service address and the access notes. Access notes can include door codes, alarm codes, keys, and pets.",
  "Press Clock in when you start the job and Clock out when you finish. That time is what the office uses for hours and payroll.",
  "Check the tasks for the visit and press Save checklist. To add a picture, choose a photo and press Upload photo.",
  "A job marked Covering is a visit you are doing for someone who is out. It is on your schedule.",
  "Press Sign out when you are done. Office staff use the office sign-in page instead of this one.",
];
