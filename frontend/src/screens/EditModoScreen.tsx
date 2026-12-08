import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Animated, { FadeInDown, FadeOutUp, LinearTransition } from 'react-native-reanimated';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { api } from '@/lib/api';
import { colors } from '@/theme';
import { Botao, Card } from '@/ui/components';
import { TecladoView } from '@/ui/TecladoView';
import { TelaCarregando } from '@/ui/LoadingDog';
import type { RootStackParamList } from '@/navigation/RootNavigator';

type Nav = NativeStackNavigationProp<RootStackParamList>;
type Rt = RouteProp<RootStackParamList, 'EditModo'>;
type Modos = Record<string, Record<string, unknown>>;
type Valor = number | boolean | number[] | string | string[];
type Tipo = 'bool' | 'cap' | 'range' | 'text' | 'opcao' | 'lista';

// ── categorias (ordem de exibição) ──────────────────────────────────────────
const CATS: { key: string; titulo: string }[] = [
  { key: 'alvo', titulo: 'Alvo e ações' },
  { key: 'limites', titulo: 'Limites de segurança' },
  { key: 'aquecimento', titulo: 'Aquecimento humano' },
  { key: 'ritmo', titulo: 'Ritmo e delays' },
  { key: 'horario', titulo: 'Horário' },
  { key: 'outros', titulo: 'Outros' },
];

// ── metadata dos campos (rótulo, categoria, tipo, sugestão ao ligar) ─────────
// tipo 'cap'   → toggle; ligado abre 1 número; desligado = 0 (sem limite)
// tipo 'range' → toggle; ligado abre "de X até Y"; desligado = [0,0] (sem)
// tipo 'bool'  → só o interruptor
// tipo 'opcao' → escolhe UMA das `opcoes` (chips); sempre tem valor (sem toggle)
// tipo 'lista' → vários textos (ex: as mensagens do DM); vazio = o padrão do bot (sem toggle)
type Opcao = { valor: string; label: string };
type MetaF = { label: string; cat: string; tipo: Tipo; sug?: Valor; dica?: string; opcoes?: Opcao[] };
const META: Record<string, MetaF> = {
  aplicar_caps: { label: 'Respeitar limites', cat: 'limites', tipo: 'bool',
    dica: 'Desligado = ignora os limites abaixo e roda até o Instagram bloquear.' },
  max_follows_dia: { label: 'Máx. follows por dia', cat: 'limites', tipo: 'cap', sug: 60 },
  max_follows_hora: { label: 'Máx. follows por hora', cat: 'limites', tipo: 'cap', sug: 15 },
  max_posts_por_run: { label: 'Máx. posts por run', cat: 'limites', tipo: 'cap', sug: 5 },
  limite_follows_run: { label: 'Máx. follows reais por run', cat: 'limites', tipo: 'cap', sug: 150,
    dica: 'Só quem virou "Seguindo" (público). Pedido a privado NÃO conta aqui.' },
  limite_interacoes_run: { label: 'Máx. interações por run', cat: 'limites', tipo: 'cap', sug: 200,
    dica: 'Toda ação de follow: público + pedido a privado. É o que o IG conta pro rate-limit.' },
  max_dms_dia: { label: 'Máx. DMs por dia', cat: 'limites', tipo: 'cap', sug: 50 },
  max_dms_hora: { label: 'Máx. DMs por hora', cat: 'limites', tipo: 'cap', sug: 15 },
  max_dms_por_run: { label: 'Máx. DMs por run', cat: 'limites', tipo: 'cap', sug: 30 },
  pausa_longa_cada: { label: 'Pausa longa a cada N ações', cat: 'ritmo', tipo: 'cap', sug: 10 },
  delay_follow: { label: 'Delay entre follows (s)', cat: 'ritmo', tipo: 'range', sug: [3, 8] },
  delay_dm: { label: 'Delay entre DMs (s)', cat: 'ritmo', tipo: 'range', sug: [5, 20] },
  delay_post: { label: 'Delay entre posts (s)', cat: 'ritmo', tipo: 'range', sug: [180, 480] },
  delay_acao_ui: { label: 'Delay de navegação (s)', cat: 'ritmo', tipo: 'range', sug: [1, 4] },
  pausa_longa: { label: 'Duração da pausa longa (s)', cat: 'ritmo', tipo: 'range', sug: [5, 15] },
  delay_entre_chats: { label: 'Delay entre chats (s)', cat: 'ritmo', tipo: 'range', sug: [120, 300] },
  usar_delay_entre_chats: { label: 'Esperar entre chats', cat: 'ritmo', tipo: 'bool' },
  delay_scroll: { label: 'Delay entre rolagens (s)', cat: 'ritmo', tipo: 'range', sug: [2, 6] },
  humanizar: { label: 'Humanizar (pausas navegando)', cat: 'ritmo', tipo: 'bool',
    dica: 'No meio de seguir/mandar DM, sai e navega (feed, story, curtir) e volta — quebra o padrão de rajada, que é o que o IG mais pega.' },
  pausa_cada: { label: 'Pausa humana a cada N ações', cat: 'ritmo', tipo: 'cap', sug: 10,
    dica: 'A cada quantos follows/DMs ele dá a paradinha pra navegar.' },
  active_hours: { label: 'Janela de horário (0–23)', cat: 'horario', tipo: 'range', sug: [9, 23] },
  // ── aquecimento humano ──
  duracao_min: { label: 'Duração da navegação (min)', cat: 'aquecimento', tipo: 'range', sug: [3, 7] },
  max_curtidas: { label: 'Máx. curtidas por run', cat: 'aquecimento', tipo: 'cap', sug: 5 },
  prob_curtir: { label: 'Chance de curtir por rolagem (%)', cat: 'aquecimento', tipo: 'cap', sug: 30,
    dica: 'De 0 a 100. Ex: 30 = 30% de chance de curtir a cada rolagem (até o máximo acima).' },
  ver_stories: { label: 'Ver stories', cat: 'aquecimento', tipo: 'bool' },
  max_stories: { label: 'Máx. stories por run', cat: 'aquecimento', tipo: 'cap', sug: 5 },
  prob_story: { label: 'Chance de ver stories (%)', cat: 'aquecimento', tipo: 'cap', sug: 25,
    dica: 'De 0 a 100. Chance de ir dar uma olhada nos stories durante a navegação.' },
  ver_explore: { label: 'Passar no explorar', cat: 'aquecimento', tipo: 'bool' },
  // ── like + repost ──
  alvo: { label: 'Conta-alvo', cat: 'alvo', tipo: 'text', sug: 'brechoquasenadaa',
    dica: 'De quem curtir/repostar os posts (sem o @). Ex: brechoquasenadaa.' },
  curtir: { label: 'Curtir os posts', cat: 'alvo', tipo: 'bool' },
  repostar: { label: 'Repostar os posts', cat: 'alvo', tipo: 'bool',
    dica: 'Repost nativo do IG (via web). Se o botão não existir no web, ele avisa e segue só curtindo.' },
  primeira_vez_ultimos: { label: 'Na 1ª vez, pegar os N mais recentes', cat: 'alvo', tipo: 'cap', sug: 10,
    dica: 'Quantos posts do alvo pegar na 1ª run (o drop). Depois pega só os novos, sozinho.' },
  max_por_run: { label: 'Máx. posts por run', cat: 'limites', tipo: 'cap', sug: 15,
    dica: 'Teto de posts por execução. Desligado = processa todos os pendentes.' },
  // ── story-repost ──
  selecao: { label: 'O que postar', cat: 'alvo', tipo: 'opcao', sug: 'aleatorio',
    opcoes: [{ valor: 'aleatorio', label: 'Aleatório' }, { valor: 'drop_novo', label: 'Drop novo' }],
    dica: 'Aleatório: sorteia entre TODAS as peças disponíveis (o último drop incluso). Drop novo: só as disponíveis do último drop postado. Nos dois, cada conta só repete peça depois de postar todas.' },
  repost_card: { label: 'Repostar como card', cat: 'alvo', tipo: 'bool',
    dica: 'Ligado: o post como card (dá pra tocar e abrir o post). Desligado: só a foto em tela cheia.' },
  estilo: { label: 'Estilo do story', cat: 'alvo', tipo: 'opcao', sug: 'vitrine',
    opcoes: [{ valor: 'vitrine', label: 'Vitrine' }, { valor: 'original', label: 'Igual o Insta' }],
    dica: 'Vitrine: fundo laranja do brechó + etiqueta de preço + chamada. Igual o Insta: cópia do card do app, sem preço.' },
  mostrar_preco: { label: 'Etiqueta de preço', cat: 'alvo', tipo: 'bool',
    dica: 'Vitrine: o adesivo com o valor e o tamanho (conjunto mostra o preço fechado + o avulso).' },
  quantos_posts: { label: 'Stories por run (por conta)', cat: 'alvo', tipo: 'cap', sug: 10,
    dica: 'Quantas peças cada conta posta a cada run. No lote, cada conta posta esse tanto.' },
  texto: { label: 'Chamada embaixo do card', cat: 'alvo', tipo: 'text', sug: '',
    dica: 'Em branco = "comente “fila” para garantir a sua!".' },
  link: { label: 'Link (sticker)', cat: 'alvo', tipo: 'text', sug: '',
    dica: 'Link opcional (sticker). Exige conta elegível a link no story.' },
};

// ── campos dos modos reformulados pro EMULADOR (20/10/2026) ──
const META_EMULADOR: Record<string, MetaF> = {
  // auto follow
  limite_follows_conta: { label: 'Máx. follows por conta', cat: 'limites', tipo: 'cap', sug: 80,
    dica: 'Teto em cada conta. Desligado = segue até o Instagram dar soft-block (~73 a 85 por conta).' },
  max_posts_conta: { label: 'Máx. posts por conta', cat: 'limites', tipo: 'cap', sug: 3,
    dica: 'Quantos posts do chat cada conta processa. Desligado = até acabar ou bater o teto.' },
  teto_follows_lote: { label: 'Teto de follows do lote', cat: 'limites', tipo: 'cap', sug: 400,
    dica: 'Soma de todas as contas do lote. ~420 follows em pouco tempo já travou o aparelho.' },
  parar_lote_apos_softblocks: { label: 'Parar o lote após N soft-blocks', cat: 'limites', tipo: 'cap', sug: 2,
    dica: 'N contas seguidas em soft-block (a última sem nenhum follow) = provável limite do aparelho: para o lote.' },
  cooldown_softblock_h: { label: 'Descanso após soft-block (h)', cat: 'limites', tipo: 'cap', sug: 12,
    dica: 'A conta que tomou soft-block fica de fora do lote por essas horas (só tempo cura o teto).' },
  pausa_entre_contas: { label: 'Pausa entre contas (s)', cat: 'ritmo', tipo: 'range', sug: [90, 240],
    dica: 'Respiro entre uma conta e outra no lote — espalha a carga do aparelho.' },
  // rounds (02/12): divide a meta por conta em N rodadas pela frota (suaviza o soft-block)
  rounds: { label: 'Rounds (rodadas)', cat: 'limites', tipo: 'cap', sug: 2,
    dica: 'Divide a meta por conta em N rodadas pela frota toda. Ex: 100 em 2 rounds = 50, a conta descansa (enquanto as outras rodam) e faz +50 — bem menos bloqueio. Desligado/1 = tudo de uma vez. Número quebrado o bot compensa.' },
  // dm followers
  max_dms_por_conta: { label: 'Máx. DMs por conta', cat: 'limites', tipo: 'cap', sug: 10,
    dica: 'Por run, contando só DM que saiu (pulado não gasta).' },
  primeira_vez_n: { label: 'Na 1ª vez, só os N mais recentes', cat: 'alvo', tipo: 'cap', sug: 20,
    dica: 'Na primeira run de uma conta, manda só pros N que seguiram mais recentemente; o resto fica sem DM.' },
  idade_max_dias: { label: 'Seguiu há no máximo (dias)', cat: 'alvo', tipo: 'cap', sug: 7,
    dica: 'Quem seguiu há mais tempo que isso não recebe (agradecer 3 semanas depois fica estranho).' },
  ordem: { label: 'Ordem', cat: 'alvo', tipo: 'opcao', sug: 'recentes',
    opcoes: [{ valor: 'recentes', label: 'Recentes primeiro' }, { valor: 'antigos', label: 'Antigos primeiro' }] },
  mensagens: { label: 'Mensagens', cat: 'alvo', tipo: 'lista',
    dica: 'Vazio = as 5 padrão (com o desconto de 10%). {username} vira o @ da pessoa. Toda mensagem tem que ter @brechoquasenadaa — sem ela o bot não reconhece quem já recebeu.' },
  pausa_humana_cada: { label: 'Navegar no feed a cada N pessoas', cat: 'ritmo', tipo: 'cap', sug: 6,
    dica: 'De vez em quando sai, rola o feed e volta — quebra o padrão de rajada.' },
  resfriar_conta_h: { label: 'Descanso após falha (h)', cat: 'limites', tipo: 'cap', sug: 24,
    dica: 'Depois de "Falha ao enviar", soft-block ou bloqueio, a conta fica de fora por essas horas.' },
  // story repost
  fundo: { label: 'Fundo', cat: 'alvo', tipo: 'opcao', sug: 'laranja',
    opcoes: [{ valor: 'laranja', label: 'Laranja do brechó' }, { valor: 'instagram', label: 'Do Instagram' }],
    dica: 'Laranja: pinta com o conta-gotas. Do Instagram: o fundo que o IG gera pro post — bem mais rápido.' },
  chamada: { label: 'Chamada embaixo do card', cat: 'alvo', tipo: 'text', sug: '',
    dica: 'Vira maiúsculas, até 3 linhas. Vazio = COMENTE “FILA” PARA GARANTIR A SUA!' },
  pausa_story: { label: 'Pausa entre stories (s)', cat: 'ritmo', tipo: 'range', sug: [3, 8] },
  tentativas_por_peca: { label: 'Tentativas por peça', cat: 'outros', tipo: 'cap', sug: 2,
    dica: 'Se a conferência barrar o story, tenta a mesma peça de novo até N vezes.' },
  manter_ligado: { label: 'Deixar o emulador ligado no fim', cat: 'outros', tipo: 'bool',
    dica: 'Pra rodar de novo em seguida sem esperar ligar (gasta memória do PC enquanto isso).' },
  // like + repost (28/10)
  max_acoes_dia: { label: 'Máx. curtidas + reposts por dia', cat: 'limites', tipo: 'cap', sug: 60,
    dica: 'Por conta, contando as últimas 24h. Chegou no teto, a conta fica pra próxima run.' },
  // garimpo (07/11)
  meta: { label: 'Posts por conta', cat: 'limites', tipo: 'cap', sug: 10,
    dica: 'Quantos posts cada conta manda no grupo nesta run.' },
  min_seguidores: { label: 'Seguidores mínimos do perfil', cat: 'alvo', tipo: 'cap', sug: 1000,
    dica: 'Só garimpa post de perfil com pelo menos esse tanto de seguidores. Desligado = qualquer perfil.' },
  min_curtidas: { label: 'Curtidas mínimas da foto', cat: 'alvo', tipo: 'cap', sug: 5,
    dica: 'A foto escolhida precisa ter pelo menos esse tanto de curtidas. Desligado = qualquer foto.' },
  min_novos: { label: 'Mínimo de pessoas novas na lista', cat: 'alvo', tipo: 'cap', sug: 15,
    dica: 'Quantas pessoas da lista de curtidas a frota ainda NÃO seguiu. Menos que isso o post não rende e é descartado.' },
  // like fallback (09/11)
  perfis: { label: 'Perfis por conta', cat: 'limites', tipo: 'cap', sug: 20,
    dica: 'Quantas pessoas cada conta visita nesta run (curte, vê os stories e abre um destaque).' },
  curtidas: { label: 'Fotos curtidas por perfil', cat: 'alvo', tipo: 'cap', sug: 3,
    dica: 'Quantas fotos de cada pessoa a conta curte, das mais novas pra trás.' },
  dias_min: { label: 'Seguido há pelo menos (dias)', cat: 'alvo', tipo: 'cap', sug: 1,
    dica: 'Só entra quem a conta seguiu há pelo menos esse tanto e ainda não segue o brechó.' },
  dias_max: { label: 'Prioridade: seguidos até (dias)', cat: 'alvo', tipo: 'cap', sug: 7,
    dica: 'Primeiro quem foi seguido até esse tanto de dias atrás (o mais recente primeiro); acabando, pega os mais antigos.' },
  destaque: { label: 'Abrir um destaque', cat: 'alvo', tipo: 'bool',
    dica: 'Além das curtidas, abre um destaque da pessoa (aparece pra ela que a conta viu).' },
  // funil (13/11): o like vem primeiro e o follow vira a 2ª chamada
  frio: { label: 'Quando a fila acabar, curtir os curtidores do chat', cat: 'alvo', tipo: 'bool', sug: true,
    dica: 'Acabou quem a conta seguiu: ela curte os curtidores dos posts do chat que a frota nunca tocou. Privado vai pro começo do próximo Auto Follow dessa conta.' },
  // pré-drop (05/11)
  feed: { label: 'Carrossel no feed', cat: 'outros', tipo: 'bool',
    dica: 'Publica as fotos do pré-drop no feed da conta, com a legenda do brechó + "no @brechoquasenadaa".' },
  stories: { label: 'Fotos no story', cat: 'outros', tipo: 'bool',
    dica: 'Reposta o post do brechó no story, uma foto do carrossel por story, com o fundo laranja.' },
  ativem: { label: 'Story "ativem as notificações"', cat: 'outros', tipo: 'bool',
    dica: 'Fecha com a arte "ATIVEM AS NOTIFICAÇÕES" e a menção ao @brechoquasenadaa (só depois de todas as fotos).' },
};
Object.assign(META, META_EMULADOR);

// o mesmo campo muda de sentido/sugestão conforme o bot
const META_BOT: Record<string, Record<string, Partial<MetaF>>> = {
  'auto-follow': {
    delay_follow: { sug: [2, 5] },
    pausa_longa_cada: { label: 'Pausa longa a cada N follows', sug: 15 },
    pausa_longa: { sug: [30, 90] },
    delay_post: { sug: [120, 300] },
    rounds: { dica: 'Divide o "Máx. follows por conta" em N rodadas pela frota. Ex: 100 em 2 rounds = 50, descansa enquanto as outras rodam e faz +50 — bem menos soft-block.' },
  },
  'dm-followers': {
    max_dms_hora: { dica: 'Contado pelas DMs que já saíram na última hora (o IG limita DM).' },
    max_dms_dia: { dica: 'Contado pelas DMs das últimas 24h.' },
    delay_dm: { sug: [20, 60] },
    pausa_longa_cada: { label: 'Pausa longa a cada N DMs enviadas', sug: 5 },
    pausa_longa: { sug: [180, 420] },
  },
  'story-brecho': {
    selecao: { label: 'O que postar', sug: 'aleatorio',
      opcoes: [{ valor: 'aleatorio', label: 'Aleatório' }, { valor: 'drop_novo', label: 'Último drop' }],
      dica: 'Aleatório: sorteia entre todas as peças disponíveis. Último drop: só as disponíveis do último drop postado, na ordem do #p; cada conta pula o que já postou desse drop.' },
    abertura: { label: 'Story de abertura "DROP ON!"', cat: 'alvo', tipo: 'bool',
      dica: 'No último drop: posta a arte "DROP ON!" antes das peças (uma vez por drop em cada conta).' },
    quantos_posts: { label: 'Stories por run',
      dica: 'Quantas peças postar no story a cada run. No último drop, desligado = todas as disponíveis do drop.' },
    mostrar_preco: { dica: 'A etiqueta com o preço e o tamanho no canto do card.' },
  },
  'like-repost': {
    selecao: { label: 'Quais posts', sug: 'drop',
      opcoes: [{ valor: 'drop', label: 'Último drop' }, { valor: 'recentes', label: 'Os mais recentes' }],
      dica: 'Último drop: todas as peças do drop mais novo (as vendidas também) + o post de pré-drop. Se o pré-drop do próximo drop já saiu e as peças ainda não, faz só ele. Os mais recentes: os N posts mais novos do brechó. Cada conta pula o que já fez.' },
    quantos_posts: { label: 'Quantos posts', sug: 12,
      dica: 'Nos mais recentes, quantos posts pegar. No último drop, teto de peças (desligado = o drop inteiro).' },
    curtir: { label: 'Curtir os posts' },
    repostar: { label: 'Republicar os posts',
      dica: 'O botão Republicar do app. Conta que ainda não tem o botão (o IG libera aos poucos) só curte.' },
    max_posts_conta: { label: 'Máx. posts por conta', sug: 8,
      dica: 'Quantos posts cada conta faz nesta run. Desligado = todos os que faltam.' },
    resfriar_conta_h: { label: 'Descanso após bloqueio (h)', sug: 12,
      dica: 'Depois de bloqueio ou soft-block (a curtida/o repost não colou), a conta fica de fora por essas horas.' },
    delay_post: { sug: [20, 60] },
    delay_acao_ui: { label: 'Espera entre curtir e republicar (s)', sug: [2, 5] },
    pausa_longa_cada: { label: 'Pausa longa a cada N posts', sug: 8,
      dica: 'De vez em quando sai, rola o feed e espera — quebra o padrão de rajada.' },
    pausa_longa: { sug: [90, 240] },
    pausa_entre_contas: { sug: [60, 180] },
    rounds: { dica: 'Divide o "Máx. posts por conta" em N rodadas pela frota. Ex: 8 em 2 rounds = 4, descansa enquanto as outras rodam e faz +4 — menos bloqueio de curtida/repost.' },
  },
  'pre-drop': {
    pausa_entre_contas: { sug: [30, 90] },
  },
  'like-fallback': {
    stories: { label: 'Curtir os stories', cat: 'alvo', sug: true,
      dica: 'Se a pessoa tiver story no ar, a conta vê e curte.' },
    destaque: { sug: true },
  },
};

// campos ESCONDIDOS do editor (o bot já cuida deles; não faz sentido mexer)
const OCULTOS = new Set([
  'pular_ja_seguidos', 'pular_pendentes', 'seguir_privados', 'start_from_oldest_se_vazio',
]);

// valores dos ocultos gravados SEMPRE (garante o comportamento certo sem depender do worker):
// seguir privados LIGADO por padrão, pula quem já seguiu/pediu, e não age sozinho se vazio.
const OCULTOS_DEFAULT: Record<string, Record<string, Valor>> = {
  // o grupo do Garimpo é fixo (o chat que o Auto Follow lê): não aparece no editor, sempre gravado
  garimpo: { grupo: 'vaitomanoquasenada' },
};

// bots com o esquema NOVO (emulador): ao editar, a tela mostra exatamente estes campos (os antigos
// que não fazem mais sentido somem ao salvar)
const ESQUEMA_NOVO = new Set(['auto-follow', 'dm-followers', 'story-brecho', 'like-repost', 'pre-drop', 'garimpo',
  'like-fallback']);

// campos de um modo NOVO (zerado), por bot — a fonte da verdade quando não há template
const CAMPOS_NOVO: Record<string, string[]> = {
  'auto-follow': [
    'limite_follows_conta', 'rounds', 'max_posts_conta', 'teto_follows_lote', 'parar_lote_apos_softblocks',
    'cooldown_softblock_h', 'delay_follow', 'pausa_longa_cada', 'pausa_longa', 'delay_post', 'pausa_entre_contas',
  ],
  'dm-followers': [
    'primeira_vez_n', 'idade_max_dias', 'ordem', 'mensagens', 'max_dms_por_conta', 'max_dms_hora',
    'max_dms_dia', 'resfriar_conta_h', 'delay_dm', 'delay_acao_ui', 'pausa_longa_cada', 'pausa_longa',
    'pausa_humana_cada', 'pausa_entre_contas',
  ],
  'story-brecho': [
    'selecao', 'abertura', 'quantos_posts', 'fundo', 'mostrar_preco', 'chamada', 'pausa_story',
    'tentativas_por_peca', 'manter_ligado',
  ],
  'human-warmup': [
    'aplicar_caps', 'duracao_min', 'max_curtidas', 'prob_curtir', 'ver_stories', 'max_stories',
    'prob_story', 'ver_explore', 'delay_scroll', 'delay_acao_ui', 'active_hours',
  ],
  'like-repost': [
    'selecao', 'quantos_posts', 'curtir', 'repostar', 'max_posts_conta', 'rounds', 'max_acoes_dia',
    'resfriar_conta_h', 'delay_acao_ui', 'delay_post', 'pausa_longa_cada', 'pausa_longa',
    'pausa_entre_contas',
  ],
  'pre-drop': ['feed', 'stories', 'ativem', 'pausa_entre_contas'],
  'garimpo': ['meta', 'min_seguidores', 'min_curtidas', 'min_novos'],
  'like-fallback': ['perfis', 'curtidas', 'dias_min', 'dias_max', 'stories', 'destaque', 'frio'],
  'story-repost': [
    'selecao', 'quantos_posts', 'repost_card', 'estilo', 'mostrar_preco', 'texto', 'link',
    'delay_post', 'active_hours',
  ],
};

function metaDe(k: string, v: unknown, botId?: string): MetaF {
  const extra = botId ? META_BOT[botId]?.[k] : undefined;
  if (META[k]) return extra ? { ...META[k], ...extra } : META[k];
  const tipo: Tipo = typeof v === 'boolean' ? 'bool' : typeof v === 'string' ? 'text'
    : Array.isArray(v) ? 'range' : 'cap';
  return { label: k, cat: 'outros', tipo };
}

const zerado = (tipo: Tipo): Valor =>
  (tipo === 'bool' ? false : tipo === 'text' || tipo === 'opcao' ? '' : tipo === 'range' ? [0, 0]
    : tipo === 'lista' ? [] : 0);

// tipos SEM toggle (o valor é editado direto): textos, opção e lista
const ehString = (tipo: Tipo) => tipo === 'text' || tipo === 'opcao' || tipo === 'lista';

function temValor(tipo: Tipo, v: Valor): boolean {
  if (tipo === 'bool') return Boolean(v);
  if (tipo === 'lista') return Array.isArray(v) && v.length > 0;
  if (ehString(tipo)) return Boolean(String(v ?? '').trim());
  if (tipo === 'range') { const a = v as number[]; return (a?.[0] || 0) > 0 || (a?.[1] || 0) > 0; }
  return (v as number) > 0;
}

const num = (t: string): number => { const n = parseFloat(t.replace(',', '.')); return isNaN(n) ? 0 : n; };
// mostra vazio quando é 0 (pra dar pra apagar e digitar do zero sem ficar "0" preso)
const txt = (n: number): string => (n ? String(n) : '');

export function EditModoScreen() {
  const nav = useNavigation<Nav>();
  const { botId, modoNome, criar } = useRoute<Rt>().params;
  const [todos, setTodos] = useState<Modos>({});
  const [modo, setModo] = useState<Record<string, Valor>>({});
  const [ligados, setLigados] = useState<Set<string>>(new Set());   // toggles ON (separado do valor!)
  const [nome, setNome] = useState(criar ? '' : modoNome);
  const [carregando, setCarregando] = useState(true);
  // campos de TEXTO (string) não são editáveis aqui: o editor trata tudo como número e
  // zerava eles ao salvar. Guardo à parte e devolvo intactos no montarFinal.
  const [passthrough, setPassthrough] = useState<Record<string, unknown>>({});

  useEffect(() => {
    api.getModos(botId)
      .then((m) => {
        setTodos(m);
        const existente = m[modoNome] as Record<string, Valor> | undefined;
        // modo que ainda não foi salvo (o "padrão" virtual) usa o template completo — senão
        // a tela vinha VAZIA (Object.keys de um modo inexistente = [], sem campos pra configurar).
        const usarTemplate = criar || !existente;
        // esquema novo (emulador): sempre os campos atuais do bot, mesmo editando um modo antigo
        const campos = usarTemplate || ESQUEMA_NOVO.has(botId)
          ? (CAMPOS_NOVO[botId] ?? Object.keys(Object.values(m)[0] ?? {}))
          : Object.keys(existente);
        const base: Record<string, Valor> = {};
        const on = new Set<string>();
        const passa: Record<string, unknown> = {};
        campos.filter((k) => !OCULTOS.has(k)).forEach((k) => {
          const orig = criar ? undefined : existente?.[k];
          const meta = metaDe(k, orig, botId);
          // string SEM meta 'text' (não editável) → passthrough: preserva e não renderiza
          if (!usarTemplate && typeof orig === 'string' && !ehString(meta.tipo)) { passa[k] = orig; return; }
          // campo liga/desliga que o modo ainda não tem → o padrão do BOT (`sug`), não "desligado": o `frio`
          // do Like Fallback saía false ao editar outro campo e a fonte do chat parava sem ninguém pedir (13/11)
          const v = usarTemplate || orig === undefined
            ? (meta.tipo === 'lista' ? [] : ehString(meta.tipo) ? ((meta.sug as string) ?? '')
              : meta.tipo === 'bool' && typeof meta.sug === 'boolean' ? meta.sug : zerado(meta.tipo))
            : orig;
          base[k] = v;
          if (!ehString(meta.tipo) && temValor(meta.tipo, v)) on.add(k);   // já vem ligado se tinha valor
        });
        setModo(base);
        setLigados(on);
        setPassthrough(passa);
      })
      .catch(() => {})
      .finally(() => setCarregando(false));
  }, [botId, modoNome, criar]);

  const setCampo = (k: string, v: Valor) => setModo((prev) => ({ ...prev, [k]: v }));

  function alternar(k: string, tipo: Tipo, on: boolean) {
    if (tipo === 'bool') { setCampo(k, on); return; }
    setLigados((prev) => { const n = new Set(prev); on ? n.add(k) : n.delete(k); return n; });
    if (on && !temValor(tipo, modo[k])) setCampo(k, metaDe(k, modo[k], botId).sug ?? (tipo === 'range' ? [1, 1] : 1));
  }

  // monta o modo final: campo ligado usa o valor; desligado vira 0 / [0,0]
  function montarFinal(): Record<string, Valor> {
    const out: Record<string, Valor> = {
      ...(OCULTOS_DEFAULT[botId] ?? {}), ...(passthrough as Record<string, Valor>),
    };
    Object.keys(modo).forEach((k) => {
      const tipo = metaDe(k, modo[k], botId).tipo;
      if (tipo === 'bool') out[k] = Boolean(modo[k]);
      else if (tipo === 'lista') out[k] = ((modo[k] as string[]) ?? []).map((t) => String(t).trim()).filter(Boolean);
      else if (tipo === 'text') {
        // só a conta-alvo tira o "@" na frente; texto/link ficam como digitados
        const s = String(modo[k] ?? '').trim();
        out[k] = k === 'alvo' ? s.replace(/^@+/, '') : s;
      }
      else if (tipo === 'opcao') out[k] = String(modo[k] || (META[k]?.sug as string) || '');
      else out[k] = ligados.has(k) ? modo[k] : zerado(tipo);
    });
    return out;
  }

  async function gravar(nomeFinal: string) {
    try {
      const proximos = { ...todos };
      // renomeou (editando e o nome mudou) → remove a chave antiga pra não duplicar
      if (!criar && nomeFinal !== modoNome) delete proximos[modoNome];
      proximos[nomeFinal] = montarFinal();
      await api.putModos(botId, proximos);
      Alert.alert('Salvo!', `Modo "${nomeFinal}" salvo.`);
      nav.goBack();
    } catch {
      Alert.alert('Ops', 'Não consegui salvar.');
    }
  }

  function salvar() {
    const n = nome.trim();
    if (!n) { Alert.alert('Falta o nome', 'Dê um nome pro modo (ex: turbo, seguro).'); return; }
    // colisão: nome já usado por OUTRO modo (criar, ou renomear pra cima de um existente)
    if (todos[n] && n !== modoNome) { Alert.alert('Já existe', `Já tem um modo "${n}".`); return; }
    gravar(n);
  }

  function apagar() {
    Alert.alert('Apagar modo', `Apagar o modo "${modoNome}"? Não dá pra desfazer.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Apagar', style: 'destructive', onPress: async () => {
        const resto = { ...todos }; delete resto[modoNome];
        try { await api.putModos(botId, resto); nav.goBack(); }
        catch { Alert.alert('Ops', 'Não consegui apagar.'); }
      } },
    ]);
  }

  if (carregando) return <TelaCarregando />;

  const porCat = CATS.map((c) => ({
    ...c,
    campos: Object.keys(modo).filter((k) => metaDe(k, modo[k], botId).cat === c.key),
  })).filter((c) => c.campos.length > 0);

  return (
    <TecladoView>
      <ScrollView style={styles.tela} contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">

        <Animated.View entering={FadeInDown.duration(300)} layout={LinearTransition.duration(220)}>
          <Card style={{ gap: 8 }}>
            <Text style={styles.label}>Nome do modo</Text>
            <TextInput style={styles.input} placeholder="ex: turbo, seguro"
              placeholderTextColor={colors.textoFraco} value={nome} onChangeText={setNome} autoCapitalize="none" />
            <Text style={styles.dica}>
              {criar ? 'Tudo começa desligado. Ligue só o que quiser e ponha o valor.'
                     : 'Dá pra renomear aqui — é só mudar o nome e salvar.'}
            </Text>
          </Card>
        </Animated.View>

        {porCat.map((c, i) => (
          <Animated.View key={c.key} entering={FadeInDown.delay(60 + i * 50).duration(300)}
            layout={LinearTransition.duration(220)}>
            <Card style={{ gap: 4 }}>
              <Text style={styles.secaoTitulo}>{c.titulo}</Text>
              {c.campos.map((k) => {
                const meta = metaDe(k, modo[k], botId);
                const on = meta.tipo === 'bool' ? Boolean(modo[k]) : ligados.has(k);
                return (
                  <Campo key={k} meta={meta} valor={modo[k]} on={on}
                    onToggle={(v) => alternar(k, meta.tipo, v)} onChange={(v) => setCampo(k, v)} />
                );
              })}
            </Card>
          </Animated.View>
        ))}

        {criar ? (
          <Botao title="Criar modo" onPress={salvar} />
        ) : (
          <>
            <Botao title="Salvar modo" onPress={salvar} />
            <Botao title="Apagar modo" cor={colors.card2} txtCor={colors.erro} onPress={apagar} />
          </>
        )}
      </ScrollView>
    </TecladoView>
  );
}

function Campo({ meta, valor, on, onToggle, onChange }: {
  meta: MetaF; valor: Valor; on: boolean; onToggle: (on: boolean) => void; onChange: (v: Valor) => void;
}) {
  const isText = meta.tipo === 'text';
  return (
    <Animated.View style={styles.campo} layout={LinearTransition.duration(220)}>
      <View style={styles.linhaTop}>
        <Text style={styles.campoLabel}>{meta.label}</Text>
        {!ehString(meta.tipo) && (
          <Switch value={on} onValueChange={onToggle}
            trackColor={{ true: colors.marca, false: colors.border }} thumbColor="#fff" />
        )}
      </View>
      {meta.dica ? <Text style={styles.campoDica}>{meta.dica}</Text> : null}

      {isText && (
        <TextInput style={styles.input} autoCapitalize="none" autoCorrect={false}
          placeholder={typeof meta.sug === 'string' && meta.sug ? meta.sug : meta.label}
          placeholderTextColor={colors.textoFraco}
          value={String(valor ?? '')}
          onChangeText={(t) => onChange(meta.label === 'Conta-alvo' ? t.replace(/^@+/, '') : t)} />
      )}
      {meta.tipo === 'opcao' && (
        <View style={styles.chips}>
          {(meta.opcoes ?? []).map((o) => {
            const sel = (valor || meta.sug) === o.valor;
            return (
              <TouchableOpacity key={o.valor} onPress={() => onChange(o.valor)}
                style={[styles.chip, sel && styles.chipOn]}>
                <Text style={[styles.chipTxt, sel && styles.chipTxtOn]}>{o.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}
      {meta.tipo === 'lista' && (
        <View style={{ gap: 8, marginTop: 8 }}>
          {((valor as string[]) ?? []).map((t, i) => (
            <View key={i} style={styles.listaLinha}>
              <TextInput style={[styles.input, styles.listaInput]} multiline autoCapitalize="none"
                placeholder="oii {username}! ... @brechoquasenadaa ..." placeholderTextColor={colors.textoFraco}
                value={t}
                onChangeText={(novo) => onChange(((valor as string[]) ?? []).map((x, j) => (j === i ? novo : x)))} />
              <TouchableOpacity hitSlop={8} style={styles.listaRemover}
                onPress={() => onChange(((valor as string[]) ?? []).filter((_x, j) => j !== i))}>
                <Text style={styles.listaRemoverTxt}>remover</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity hitSlop={6} onPress={() => onChange([...((valor as string[]) ?? []), ''])}>
            <Text style={styles.listaAdd}>+ adicionar mensagem</Text>
          </TouchableOpacity>
        </View>
      )}
      {meta.tipo === 'cap' && on && (
        <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOutUp.duration(160)}>
          <TextInput style={styles.input} keyboardType="numeric" placeholder="0"
            placeholderTextColor={colors.textoFraco} value={txt(valor as number)}
            onChangeText={(t) => onChange(num(t))} />
        </Animated.View>
      )}
      {meta.tipo === 'range' && on && (
        <Animated.View entering={FadeInDown.duration(200)} exiting={FadeOutUp.duration(160)} style={styles.range}>
          <TextInput style={styles.inputNum} keyboardType="numeric" placeholder="0"
            placeholderTextColor={colors.textoFraco} value={txt((valor as number[])[0])}
            onChangeText={(t) => onChange([num(t), (valor as number[])[1]])} />
          <Text style={styles.ate}>até</Text>
          <TextInput style={styles.inputNum} keyboardType="numeric" placeholder="0"
            placeholderTextColor={colors.textoFraco} value={txt((valor as number[])[1])}
            onChangeText={(t) => onChange([(valor as number[])[0], num(t)])} />
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: colors.bg },
  label: { color: colors.textoFraco, fontSize: 12, fontWeight: '700', textTransform: 'uppercase' },
  dica: { color: colors.textoFraco, fontSize: 12, lineHeight: 16 },
  nomeFixo: { color: colors.texto, fontSize: 18, fontWeight: '800' },
  secaoTitulo: { color: colors.texto, fontSize: 15, fontWeight: '800', marginBottom: 6 },
  campo: { paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  linhaTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  campoLabel: { color: colors.texto, fontSize: 14, flex: 1, paddingRight: 10 },
  campoDica: { color: colors.textoFraco, fontSize: 11, marginTop: 4, lineHeight: 15 },
  input: { backgroundColor: colors.card2, color: colors.texto, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.border, marginTop: 8 },
  range: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  inputNum: { flex: 1, backgroundColor: colors.card2, color: colors.texto, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: colors.border, textAlign: 'center' },
  ate: { color: colors.textoFraco },
  // chips de opção (mesmo visual dos modos no BotScreen)
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderWidth: 1, borderColor: colors.border, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipOn: { backgroundColor: colors.laranja, borderColor: colors.laranja },
  chipTxt: { color: colors.texto },
  chipTxtOn: { color: '#0F0F0F', fontWeight: '700' },
  // tipo lista (mensagens do DM)
  listaLinha: { gap: 4 },
  listaInput: { marginTop: 0, minHeight: 64, textAlignVertical: 'top' },
  listaRemover: { alignSelf: 'flex-end' },
  listaRemoverTxt: { color: colors.erro, fontSize: 12, fontWeight: '700' },
  listaAdd: { color: colors.marca, fontSize: 13, fontWeight: '700' },
});
