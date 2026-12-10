import type { DiagramPoint, DiagramSize } from "../flowchart/layoutDiagram";
import type { SequenceDocument, SequenceMessage, SequenceParticipant } from "./sequenceSchema";

export interface SequenceLayoutOptions {
  readonly participantWidth?: number;
  readonly participantGap?: number;
  readonly messageGap?: number;
}

type ParticipantLayout = SequenceParticipant &
  DiagramPoint &
  DiagramSize & {
    readonly lifeline: { readonly x: number; readonly startY: number; readonly endY: number };
  };

type MessageLayout = SequenceMessage & {
  readonly points: readonly DiagramPoint[];
  readonly labelPosition: DiagramPoint;
};

export interface SequenceLayout extends DiagramSize {
  readonly participants: readonly ParticipantLayout[];
  readonly messages: readonly MessageLayout[];
}

const margin = 24;
const headerHeight = 42;

/** Lays out participants and messages in their document order. Appends preserve existing message coordinates. */
export function layoutSequence(document: SequenceDocument, options: SequenceLayoutOptions = {}): SequenceLayout {
  const { participantWidth = 144, participantGap = 94, messageGap = 58 } = options;
  for (const size of [participantWidth, participantGap, messageGap]) {
    if (!Number.isFinite(size) || size < 1 || size > 1_000_000) {
      throw new RangeError("Sequence dimensions must be between 1 and 1,000,000.");
    }
  }

  if (document.participants.length === 0) {
    return { width: 0, height: 0, participants: [], messages: [] };
  }

  const startY = margin + headerHeight;
  const endY = startY + (document.messages.length + 1) * messageGap;
  const height = endY + margin;
  const columnWidth = participantWidth + participantGap;
  const width = 2 * margin + document.participants.length * columnWidth - participantGap;
  const participants = document.participants.map((participant, index) => {
    const x = margin + index * columnWidth;
    return {
      ...participant,
      x,
      y: margin,
      width: participantWidth,
      height: headerHeight,
      lifeline: { x: x + participantWidth / 2, startY, endY },
    };
  });
  const positions = new Map(participants.map(({ id, lifeline }) => [id, lifeline.x]));
  const messages = document.messages.map((message, index) => {
    const start = positions.get(message.from);
    const end = positions.get(message.to);
    if (start === undefined || end === undefined) {
      throw new Error(
        `Message "${message.id}" references an unknown participant. Validate the document before layout.`,
      );
    }

    const y = startY + (index + 1) * messageGap;
    const points = [{ x: start, y }];
    if (start === end) {
      const turnX = start + Math.min(36, participantWidth / 2 + participantGap / 2);
      const returnY = y + Math.min(18, messageGap / 3);
      points.push({ x: turnX, y }, { x: turnX, y: returnY }, { x: end, y: returnY });
      return { ...message, points, labelPosition: { x: (start + turnX) / 2, y: y - 9 } };
    }

    points.push({ x: end, y });
    return { ...message, points, labelPosition: { x: (start + end) / 2, y: y - 9 } };
  });

  return { width, height, participants, messages };
}
