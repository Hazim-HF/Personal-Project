// Built-in checklist for a Malay wedding in Malaysia, in the order couples
// usually tackle it. dueOffsetDays is relative to the wedding (reception)
// date: negative = before, positive = after.
//
// Stages:     MERISIK, TUNANG, PERSIAPAN, NIKAH, RESEPSI, BERTANDANG, SELEPAS
// Categories: ADAT (customs), DOKUMEN (paperwork), TEMPAT (venue & decor),
//             MAKANAN (catering), PAKAIAN (attire & make-up), FOTO (photo &
//             video), JEMPUTAN (invitations & doorgifts), PENGANGKUTAN
//             (transport), LAIN (other)

const STAGES = ["MERISIK", "TUNANG", "PERSIAPAN", "NIKAH", "RESEPSI", "BERTANDANG", "SELEPAS"];
const CATEGORIES = ["ADAT", "DOKUMEN", "TEMPAT", "MAKANAN", "PAKAIAN", "FOTO", "JEMPUTAN", "PENGANGKUTAN", "LAIN"];

const T = (key, stage, category, dueOffsetDays, ms, en) => ({ key, stage, category, dueOffsetDays, ms, en });

const TEMPLATES = [
  // Merisik & early planning
  T("family_talk", "MERISIK", "LAIN", -540, "Bincang perancangan perkahwinan dengan kedua-dua keluarga", "Talk through the wedding plans with both families"),
  T("set_budget", "MERISIK", "LAIN", -510, "Tetapkan bajet keseluruhan perkahwinan", "Set the overall wedding budget"),
  T("pick_dates", "MERISIK", "LAIN", -480, "Tetapkan tarikh akad nikah dan majlis", "Pick the dates for the nikah and the reception"),
  T("merisik", "MERISIK", "ADAT", -450, "Majlis merisik oleh keluarga pihak lelaki", "Merisik visit by the groom's family"),

  // Engagement
  T("agree_hantaran", "TUNANG", "ADAT", -420, "Persetujuan wang hantaran dan mas kahwin", "Agree on the wang hantaran and mas kahwin"),
  T("engagement_ring", "TUNANG", "ADAT", -400, "Beli cincin tunang", "Buy the engagement ring"),
  T("engagement_dulang", "TUNANG", "ADAT", -380, "Sediakan dulang hantaran pertunangan", "Prepare the engagement gift trays (dulang)"),
  T("engagement_day", "TUNANG", "ADAT", -365, "Majlis pertunangan", "Engagement ceremony"),

  // Paperwork
  T("kursus_kahwin", "PERSIAPAN", "DOKUMEN", -270, "Hadiri kursus pra-perkahwinan", "Attend the pre-marriage course (kursus kahwin)"),
  T("hiv_test", "PERSIAPAN", "DOKUMEN", -150, "Buat ujian saringan HIV", "Take the HIV screening test"),
  T("marriage_application", "PERSIAPAN", "DOKUMEN", -120, "Hantar permohonan kebenaran berkahwin", "Submit the marriage permission application"),
  T("wali_documents", "PERSIAPAN", "DOKUMEN", -100, "Sediakan dokumen wali dan saksi", "Prepare the wali and witness documents"),

  // Vendors & venue
  T("book_venue", "PERSIAPAN", "TEMPAT", -300, "Tempah dewan atau lokasi majlis", "Book the hall or venue"),
  T("book_catering", "PERSIAPAN", "MAKANAN", -270, "Pilih dan tempah katering", "Choose and book the caterer"),
  T("book_pelamin", "PERSIAPAN", "TEMPAT", -240, "Tempah pelamin dan dekorasi", "Book the pelamin (dais) and decor"),
  T("book_photographer", "PERSIAPAN", "FOTO", -240, "Tempah jurugambar dan videografer", "Book the photographer and videographer"),
  T("book_mua", "PERSIAPAN", "PAKAIAN", -210, "Tempah mak andam (MUA)", "Book the make-up artist (mak andam)"),
  T("outfit_nikah", "PERSIAPAN", "PAKAIAN", -180, "Tempah baju akad nikah", "Order the nikah outfits"),
  T("outfit_reception", "PERSIAPAN", "PAKAIAN", -180, "Tempah baju resepsi", "Order the reception outfits"),
  T("guest_list", "PERSIAPAN", "JEMPUTAN", -150, "Senaraikan tetamu jemputan", "Draw up the guest list"),
  T("wedding_rings", "PERSIAPAN", "ADAT", -120, "Beli cincin perkahwinan", "Buy the wedding rings"),
  T("food_tasting", "PERSIAPAN", "MAKANAN", -120, "Sesi rasa makanan bersama katering", "Food tasting with the caterer"),
  T("ekad", "PERSIAPAN", "JEMPUTAN", -90, "Siapkan e-kad jemputan", "Finish the e-kad (digital invitation)"),
  T("doorgift", "PERSIAPAN", "JEMPUTAN", -90, "Tempah cenderahati (doorgift)", "Order the doorgifts"),
  T("book_emcee", "PERSIAPAN", "LAIN", -90, "Tempah juruacara (emcee)", "Book the emcee"),
  T("book_kompang", "PERSIAPAN", "LAIN", -90, "Tempah kumpulan kompang atau persembahan", "Book the kompang group or performers"),
  T("prewedding_shoot", "PERSIAPAN", "FOTO", -90, "Sesi fotografi pra-perkahwinan", "Pre-wedding photoshoot"),
  T("family_outfits", "PERSIAPAN", "PAKAIAN", -75, "Sediakan baju sedondon keluarga", "Arrange matching family outfits"),
  T("printed_cards", "PERSIAPAN", "JEMPUTAN", -60, "Cetak kad kahwin bercetak (jika perlu)", "Print paper invitations (if needed)"),
  T("hantaran_items", "PERSIAPAN", "ADAT", -60, "Sediakan barang dan gubahan hantaran", "Prepare the hantaran gifts and arrangements"),
  T("send_invites", "PERSIAPAN", "JEMPUTAN", -45, "Edarkan jemputan kepada tetamu", "Send out the invitations"),
  T("transport", "PERSIAPAN", "PENGANGKUTAN", -45, "Atur pengangkutan pengantin dan keluarga", "Arrange transport for the couple and family"),
  T("committee", "PERSIAPAN", "LAIN", -30, "Lantik AJK dan ahli keluarga bertugas", "Assign the committee and family helpers"),
  T("rsvp_followup", "PERSIAPAN", "JEMPUTAN", -21, "Susul RSVP tetamu", "Follow up guests who haven't RSVP'd"),
  T("final_headcount", "PERSIAPAN", "MAKANAN", -14, "Sahkan jumlah pax dengan katering", "Confirm the final headcount with the caterer"),
  T("run_of_show", "PERSIAPAN", "LAIN", -14, "Sediakan atur cara majlis", "Prepare the programme (atur cara)"),
  T("pay_balances", "PERSIAPAN", "LAIN", -7, "Jelaskan baki bayaran vendor", "Settle the remaining vendor payments"),

  // Akad nikah
  T("lafaz_practice", "NIKAH", "ADAT", -7, "Latihan lafaz akad", "Practise the akad (lafaz)"),
  T("nikah_day", "NIKAH", "ADAT", -1, "Majlis akad nikah", "Akad nikah ceremony"),

  // Reception
  T("reception_day", "RESEPSI", "TEMPAT", 0, "Majlis resepsi (walimatul urus)", "Reception (walimatul urus)"),

  // Bertandang
  T("bertandang_day", "BERTANDANG", "ADAT", 7, "Majlis bertandang (sambut menantu)", "Bertandang (welcoming the couple at the groom's side)"),

  // Afterwards
  T("thank_guests", "SELEPAS", "JEMPUTAN", 14, "Hantar ucapan terima kasih kepada tetamu", "Thank your guests"),
  T("marriage_certificate", "SELEPAS", "DOKUMEN", 30, "Ambil sijil dan kad nikah", "Collect the marriage certificate and card"),
  T("update_records", "SELEPAS", "DOKUMEN", 60, "Kemas kini status perkahwinan (JPN, bank, KWSP, LHDN)", "Update your marital status (JPN, bank, KWSP, LHDN)"),
  T("collect_album", "SELEPAS", "FOTO", 90, "Terima album dan video perkahwinan", "Collect the wedding album and video"),
];

const TEMPLATE_BY_KEY = new Map(TEMPLATES.map((t) => [t.key, t]));

module.exports = { STAGES, CATEGORIES, TEMPLATES, TEMPLATE_BY_KEY };
