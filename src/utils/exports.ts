import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import writeXlsxFile, { type Row } from 'write-excel-file/browser';
import type { ElectionConfig, ParticipantRecord, RankedCandidate } from '../types';
import { formatTimestampPtBR, formatWhatsAppInput } from './normalize';

export function exportResultsToPdf(
  config: ElectionConfig,
  ranking: RankedCandidate[],
  totalVotes: number,
  participants: ParticipantRecord[],
): void {
  const doc = new jsPDF();
  const isClosed = config.status === 'closed';
  const leaders = ranking.filter((r) => r.isLeader);
  const isTie = leaders.length > 1;

  // Header band
  doc.setFillColor(11, 30, 20);
  doc.rect(0, 0, 210, 34, 'F');
  doc.setTextColor(242, 183, 5);
  doc.setFontSize(18);
  doc.setFont('helvetica', 'bold');
  doc.text('BOFETE 2027 — CHURRASQUEIRO OFICIAL', 14, 15);
  doc.setTextColor(245, 242, 233);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Relatório ${isClosed ? 'Oficial Encerrado' : 'Parcial'} · Rodada #${config.round} · Gerado em ${new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date())}`,
    14,
    24,
  );

  // Summary headline
  doc.setTextColor(20, 20, 20);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  let summaryLine = 'Nenhum voto registrado ainda.';
  if (totalVotes > 0) {
    summaryLine = isTie
      ? `Empate oficial entre: ${leaders.map((l) => l.name).join(', ')} (${leaders[0].votes} votos cada)`
      : `Vencedor / Líder: ${leaders[0].name} — ${leaders[0].votes} votos (${leaders[0].percentage.toFixed(1)}%)`;
  }
  doc.text(summaryLine, 14, 46);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`Total geral de votos: ${totalVotes} · Participantes listados: ${participants.length}`, 14, 53);

  autoTable(doc, {
    startY: 60,
    head: [['Posição', 'Candidato', 'Votos', 'Percentual', 'Situação']],
    body: ranking.map((c) => [
      `${c.rank}º`,
      c.name,
      String(c.votes),
      `${c.percentage.toFixed(1)}%`,
      totalVotes === 0 ? 'Sem votos' : c.isTied ? 'Empate' : c.isLeader ? 'Líder' : '—',
    ]),
    headStyles: { fillColor: [11, 30, 20], textColor: [242, 183, 5] },
    alternateRowStyles: { fillColor: [245, 245, 240] },
  });

  if (participants.length > 0) {
    const afterRankingY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
    doc.setFontSize(11);
    doc.setFont('helvetica', 'bold');
    doc.text(`Registro de Participantes (Rodada #${config.round})`, 14, afterRankingY + 12);

    autoTable(doc, {
      startY: afterRankingY + 16,
      head: [['Nome Completo', 'WhatsApp', 'Candidato', 'Data / Hora']],
      body: participants.map((p) => [
        p.fullName,
        p.whatsapp ? formatWhatsAppInput(p.whatsapp) : '—',
        p.candidateName,
        formatTimestampPtBR(p.votedAt),
      ]),
      headStyles: { fillColor: [20, 45, 32], textColor: [255, 255, 255] },
      styles: { fontSize: 8.5 },
    });
  }

  doc.save(`bofete-2027-rodada-${config.round}.pdf`);
}

export async function exportResultsToExcel(
  config: ElectionConfig,
  ranking: RankedCandidate[],
  totalVotes: number,
  participants: ParticipantRecord[],
): Promise<void> {
  const rankingSheet: Row[] = [
    [
      { value: 'Posição', fontWeight: 'bold' },
      { value: 'Candidato', fontWeight: 'bold' },
      { value: 'Votos', fontWeight: 'bold' },
      { value: 'Percentual (%)', fontWeight: 'bold' },
      { value: 'Situação', fontWeight: 'bold' },
    ],
    ...ranking.map((c): Row => [
      { value: `${c.rank}º`, type: String },
      { value: c.name, type: String },
      { value: c.votes, type: Number },
      { value: Number(c.percentage.toFixed(1)), type: Number },
      {
        value: totalVotes === 0 ? 'Sem votos' : c.isTied ? 'Empate' : c.isLeader ? 'Líder' : 'Classificado',
        type: String,
      },
    ]),
  ];

  const participantsSheet: Row[] = [
    [
      { value: 'Rodada', fontWeight: 'bold' },
      { value: 'Nome Completo', fontWeight: 'bold' },
      { value: 'E-mail Verificado', fontWeight: 'bold' },
      { value: 'WhatsApp', fontWeight: 'bold' },
      { value: 'Candidato', fontWeight: 'bold' },
      { value: 'Data e Hora', fontWeight: 'bold' },
    ],
    ...participants.map((p): Row => [
      { value: p.round, type: Number },
      { value: p.fullName, type: String },
      { value: p.email, type: String },
      { value: p.whatsapp ? formatWhatsAppInput(p.whatsapp) : '', type: String },
      { value: p.candidateName, type: String },
      { value: formatTimestampPtBR(p.votedAt), type: String },
    ]),
  ];

  await writeXlsxFile([
    {
      sheet: 'Apuração',
      data: rankingSheet,
      columns: [{ width: 12 }, { width: 20 }, { width: 10 }, { width: 16 }, { width: 16 }],
    },
    {
      sheet: 'Participantes',
      data: participantsSheet,
      columns: [
        { width: 10 },
        { width: 28 },
        { width: 30 },
        { width: 18 },
        { width: 16 },
        { width: 20 },
      ],
    },
  ]).toFile(`bofete-2027-rodada-${config.round}.xlsx`);
}
