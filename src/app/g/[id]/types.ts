import type { Contact, Group, Participant, Role } from '@/lib/groups/api';

/** Lo que comparten todas las piezas de la pantalla del grupo. */
export interface GroupCtx {
  group: Group;
  me: { role: Role; participant_id: string | null };
  participants: Participant[];
  active: Participant[];
  contacts: Contact[];
  canEdit: boolean;
  nameOf: (id: string) => string;
  personOf: (id: string) => Participant | undefined;
  reload: () => Promise<void>;
}
