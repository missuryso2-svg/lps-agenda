export const support = {
  whatsappNumber: "5571999555390",
  whatsappLabel: "(71) 99955-5390",
  email: "contatopereiralucas71@gmail.com",
  path: "/contato",
  website: "https://lpsagenda.com.br",
} as const;

export const supportEmailUrl = "mailto:" + support.email;
export const supportWhatsAppUrl = "https://wa.me/" + support.whatsappNumber;
