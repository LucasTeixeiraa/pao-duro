import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  PanResponderInstance,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, withAlpha } from '../theme/colors';
import { layout } from '../theme/spacing';

interface DateTimePickerModalProps {
  visible: boolean;
  initialDateTime?: string; // "YYYY-MM-DDTHH:mm"
  /** Só o dia importa: sem o passo do horário (a hora devolvida é a de `initialDateTime`) */
  dateOnly?: boolean;
  onClose: () => void;
  onConfirm: (dateTimeString: string) => void;
}

function applyDateMask(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function applyTimeMask(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function parseAndValidateDateString(dateStr: string): { valid: boolean; year: number; month: number; day: number; error?: string } {
  const parts = dateStr.split('/');
  if (parts.length !== 3 || parts[2].length !== 4) {
    return { valid: false, year: 0, month: 0, day: 0, error: 'Digite a data completa (DD/MM/AAAA)' };
  }
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const year = parseInt(parts[2], 10);
  if (isNaN(day) || isNaN(month) || isNaN(year)) {
    return { valid: false, year: 0, month: 0, day: 0, error: 'Data inválida' };
  }
  if (year < 1970 || year > 2099) {
    return { valid: false, year: 0, month: 0, day: 0, error: 'Ano deve estar entre 1970 e 2099' };
  }
  if (month < 1 || month > 12) {
    return { valid: false, year: 0, month: 0, day: 0, error: 'Mês deve estar entre 01 e 12' };
  }
  const daysInMonth = new Date(year, month, 0).getDate();
  if (day < 1 || day > daysInMonth) {
    return {
      valid: false,
      year: 0,
      month: 0,
      day: 0,
      error: `Dia deve estar entre 01 e ${daysInMonth} para este mês/ano`,
    };
  }
  return { valid: true, year, month: month - 1, day };
}

function parseAndValidateTimeString(timeStr: string): { valid: boolean; hour: number; minute: number; error?: string } {
  const parts = timeStr.split(':');
  if (parts.length !== 2 || parts[0].length !== 2 || parts[1].length !== 2) {
    return { valid: false, hour: 0, minute: 0, error: 'Digite o horário completo (HH:mm)' };
  }
  const hour = parseInt(parts[0], 10);
  const minute = parseInt(parts[1], 10);
  if (isNaN(hour) || isNaN(minute)) {
    return { valid: false, hour: 0, minute: 0, error: 'Horário inválido' };
  }
  if (hour < 0 || hour > 23) {
    return { valid: false, hour: 0, minute: 0, error: 'Horas devem estar entre 00 e 23' };
  }
  if (minute < 0 || minute > 59) {
    return { valid: false, hour: 0, minute: 0, error: 'Minutos devem estar entre 00 e 59' };
  }
  return { valid: true, hour, minute };
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEK_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const DIAL_SIZE = 240;
const DIAL_CENTER = DIAL_SIZE / 2;
const OUTER_RADIUS = 90;
const INNER_RADIUS = 58;

export const DateTimePickerModal: React.FC<DateTimePickerModalProps> = ({
  visible,
  initialDateTime,
  dateOnly = false,
  onClose,
  onConfirm,
}) => {
  const parseInitial = () => {
    const now = new Date();
    if (!initialDateTime) {
      return {
        year: now.getFullYear(),
        month: now.getMonth(),
        day: now.getDate(),
        hour: now.getHours(),
        minute: now.getMinutes(),
      };
    }
    const [datePart, timePart] = initialDateTime.split('T');
    const [y, m, d] = datePart.split('-').map(Number);
    let hour = now.getHours();
    let minute = now.getMinutes();
    if (timePart) {
      const [h, min] = timePart.split(':').map(Number);
      hour = !isNaN(h) ? h : hour;
      minute = !isNaN(min) ? min : minute;
    }
    return {
      year: !isNaN(y) ? y : now.getFullYear(),
      month: !isNaN(m) ? m - 1 : now.getMonth(),
      day: !isNaN(d) ? d : now.getDate(),
      hour,
      minute,
    };
  };

  const initial = parseInitial();
  const [step, setStep] = useState<'date' | 'time'>('date');
  const [viewYear, setViewYear] = useState(initial.year);
  const [viewMonth, setViewMonth] = useState(initial.month);
  const [selectedDay, setSelectedDay] = useState(initial.day);
  const [selectedHour, setSelectedHour] = useState(initial.hour);
  const [selectedMinute, setSelectedMinute] = useState(initial.minute);

  // Modo do relógio: selecionando hora ou selecionando minuto
  const [timePickerMode, setTimePickerMode] = useState<'hour' | 'minute'>('hour');
  const timePickerModeRef = useRef<'hour' | 'minute'>('hour');

  useEffect(() => {
    timePickerModeRef.current = timePickerMode;
  }, [timePickerMode]);

  // Modo Digitação Direta e Jump Picker (Ano/Mês)
  const [isTypingMode, setIsTypingMode] = useState(false);
  const [isJumpPickerOpen, setIsJumpPickerOpen] = useState(false);
  const [manualDateText, setManualDateText] = useState(
    `${String(initial.day).padStart(2, '0')}/${String(initial.month + 1).padStart(2, '0')}/${initial.year}`
  );
  const [manualTimeText, setManualTimeText] = useState(
    `${String(initial.hour).padStart(2, '0')}:${String(initial.minute).padStart(2, '0')}`
  );
  const [manualError, setManualError] = useState<string | null>(null);

  // A cada abertura, recomeça da data/hora atual do formulário (o componente fica
  // montado entre aberturas e o estado inicial congelaria a hora da montagem)
  const wasVisibleRef = useRef(false);
  useEffect(() => {
    if (visible && !wasVisibleRef.current) {
      const next = parseInitial();
      setViewYear(next.year);
      setViewMonth(next.month);
      setSelectedDay(next.day);
      setSelectedHour(next.hour);
      setSelectedMinute(next.minute);
      setManualDateText(
        `${String(next.day).padStart(2, '0')}/${String(next.month + 1).padStart(2, '0')}/${next.year}`
      );
      setManualTimeText(
        `${String(next.hour).padStart(2, '0')}:${String(next.minute).padStart(2, '0')}`
      );
      setManualError(null);
      setStep('date');
      setIsJumpPickerOpen(false);
    }
    wasVisibleRef.current = visible;
    // parseInitial lê initialDateTime no momento da abertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  // Anos do seletor rápido: 5 para trás e 2 para frente do ano atual (+ o ano em vista)
  const thisYear = new Date().getFullYear();
  const yearOptions = Array.from({ length: 8 }, (_, i) => thisYear - 5 + i);
  if (!yearOptions.includes(viewYear)) {
    yearOptions.push(viewYear);
    yearOptions.sort((a, b) => a - b);
  }

  const handleSetNow = async () => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const d = now.getDate();
    const h = now.getHours();
    const min = now.getMinutes();

    setViewYear(y);
    setViewMonth(m);
    setSelectedDay(d);
    setSelectedHour(h);
    setSelectedMinute(min);
    setManualDateText(
      `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${y}`
    );
    setManualTimeText(
      `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`
    );
    setManualError(null);
    setIsJumpPickerOpen(false);
    try {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
  };

  const handleManualDateChange = (text: string) => {
    const masked = applyDateMask(text);
    setManualDateText(masked);
    setManualError(null);
    if (masked.length === 10) {
      const res = parseAndValidateDateString(masked);
      if (res.valid) {
        setViewYear(res.year);
        setViewMonth(res.month);
        setSelectedDay(res.day);
      } else if (res.error) {
        setManualError(res.error);
      }
    }
  };

  const handleManualTimeChange = (text: string) => {
    const masked = applyTimeMask(text);
    setManualTimeText(masked);
    setManualError(null);
    if (masked.length === 5) {
      const res = parseAndValidateTimeString(masked);
      if (res.valid) {
        setSelectedHour(res.hour);
        setSelectedMinute(res.minute);
      } else if (res.error) {
        setManualError(res.error);
      }
    }
  };

  const handleConfirmManualTyping = () => {
    const dateRes = parseAndValidateDateString(manualDateText);
    if (!dateRes.valid) {
      setManualError(dateRes.error || 'Data inválida');
      return;
    }
    const timeRes = parseAndValidateTimeString(manualTimeText);
    if (!timeRes.valid) {
      setManualError(timeRes.error || 'Horário inválido');
      return;
    }

    const yStr = String(dateRes.year);
    const mStr = String(dateRes.month + 1).padStart(2, '0');
    const dStr = String(dateRes.day).padStart(2, '0');
    const hStr = String(timeRes.hour).padStart(2, '0');
    const minStr = String(timeRes.minute).padStart(2, '0');

    const result = `${yStr}-${mStr}-${dStr}T${hStr}:${minStr}`;
    onConfirm(result);
    onClose();
  };

  // Inputs manuais de digitação
  const [isTypingHour, setIsTypingHour] = useState(false);
  const [isTypingMinute, setIsTypingMinute] = useState(false);
  const [typedHour, setTypedHour] = useState('');
  const [typedMinute, setTypedMinute] = useState('');

  const hourInputValue = isTypingHour
    ? typedHour
    : String(selectedHour).padStart(2, '0');
  const minuteInputValue = isTypingMinute
    ? typedMinute
    : String(selectedMinute).padStart(2, '0');

  const hourInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const minuteInputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const dialRef = useRef<React.ComponentRef<typeof View>>(null);
  const dialLayout = useRef<{
    pageX: number;
    pageY: number;
    width: number;
    height: number;
  }>({
    pageX: 0,
    pageY: 0,
    width: DIAL_SIZE,
    height: DIAL_SIZE,
  });

  // Navegar meses
  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(viewYear - 1);
    } else {
      setViewMonth(viewMonth - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(viewYear + 1);
    } else {
      setViewMonth(viewMonth + 1);
    }
  };

  // Gerar dias do mês
  const getDaysInMonth = (year: number, month: number) => {
    return new Date(year, month + 1, 0).getDate();
  };

  const getFirstDayOfWeek = (year: number, month: number) => {
    return new Date(year, month, 1).getDay();
  };

  const daysInCurrentMonth = getDaysInMonth(viewYear, viewMonth);
  const firstDay = getFirstDayOfWeek(viewYear, viewMonth);
  // Dia 31 escolhido e mês trocado para fevereiro: vale o último dia, nunca uma data que não existe
  const shownDay = Math.min(selectedDay, daysInCurrentMonth);

  // Manipulação de toque / arraste no relógio estilo Material Design
  // Só usa ref e setters de estado: estável entre renders
  const calculateFromCoords = useCallback((
    pageX: number,
    pageY: number,
    mode: 'hour' | 'minute'
  ) => {
    const { pageX: originX, pageY: originY, width, height } =
      dialLayout.current;
    const cx = width / 2;
    const cy = height / 2;
    const x = pageX - originX;
    const y = pageY - originY;
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.sqrt(dx * dx + dy * dy);

    let angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (angleDeg < 0) angleDeg += 360;

    if (mode === 'hour') {
      const step = Math.round(angleDeg / 30) % 12;
      if (dist < 75) {
        // Círculo interno (00, 13..23)
        const h = step === 0 ? 0 : step + 12;
        setSelectedHour(h);
      } else {
        // Círculo externo (1..12)
        const h = step === 0 ? 12 : step;
        setSelectedHour(h);
      }
    } else {
      // Modo minuto (0..59)
      const m = Math.round(angleDeg / 6) % 60;
      setSelectedMinute(m);
    }
  }, []);

  const calculateFromCoordsRef = useRef(calculateFromCoords);

  useEffect(() => {
    calculateFromCoordsRef.current = calculateFromCoords;
  }, [calculateFromCoords]);

  const [panResponder, setPanResponder] = useState<PanResponderInstance | null>(
    null
  );

  useEffect(() => {
    const pr = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        dialRef.current?.measure(
          (
            _x: number,
            _y: number,
            width: number,
            height: number,
            pageX: number,
            pageY: number
          ) => {
            if (width > 0) {
              dialLayout.current = { pageX, pageY, width, height };
            }
            calculateFromCoordsRef.current(
              evt.nativeEvent.pageX,
              evt.nativeEvent.pageY,
              timePickerModeRef.current
            );
          }
        );
      },
      onPanResponderMove: (evt) => {
        calculateFromCoordsRef.current(
          evt.nativeEvent.pageX,
          evt.nativeEvent.pageY,
          timePickerModeRef.current
        );
      },
      onPanResponderRelease: () => {
        // Ao soltar o ponteiro da hora, avança automaticamente para selecionar o minuto
        if (timePickerModeRef.current === 'hour') {
          setTimePickerMode('minute');
        }
      },
    });
    setPanResponder(pr);
  }, []);

  // Digitação manual de horas
  const handleHourTextChange = (text: string) => {
    const clean = text.replace(/\D/g, '');
    setTypedHour(clean);
    if (!clean) return;

    const val = parseInt(clean, 10);
    if (val >= 0 && val <= 23) {
      setSelectedHour(val);
      // Avança para o campo de minuto se 2 dígitos foram digitados ou se o dígito já define o valor
      if (clean.length === 2 || val > 2) {
        minuteInputRef.current?.focus();
        setTimePickerMode('minute');
        setIsTypingMinute(true);
        setTypedMinute('');
      }
    }
  };

  // Digitação manual de minutos
  const handleMinuteTextChange = (text: string) => {
    const clean = text.replace(/\D/g, '');
    setTypedMinute(clean);
    if (!clean) return;

    const val = parseInt(clean, 10);
    if (val >= 0 && val <= 59) {
      setSelectedMinute(val);
    }
  };

  const handleSave = () => {
    const yStr = String(viewYear);
    const mStr = String(viewMonth + 1).padStart(2, '0');
    const dStr = String(shownDay).padStart(2, '0');
    const hStr = String(selectedHour).padStart(2, '0');
    const minStr = String(selectedMinute).padStart(2, '0');

    const result = `${yStr}-${mStr}-${dStr}T${hStr}:${minStr}`;
    onConfirm(result);
    onClose();
  };

  // Calcular posição do ponteiro do relógio
  const getHandPosition = () => {
    if (timePickerMode === 'hour') {
      const isInner = selectedHour === 0 || selectedHour >= 13;
      const r = isInner ? INNER_RADIUS : OUTER_RADIUS;
      const stepIndex = isInner
        ? selectedHour === 0
          ? 0
          : selectedHour - 12
        : selectedHour % 12;
      const angleDeg = stepIndex * 30;
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      return {
        x: DIAL_CENTER + r * Math.cos(rad),
        y: DIAL_CENTER + r * Math.sin(rad),
        radius: r,
      };
    } else {
      const r = OUTER_RADIUS;
      const angleDeg = selectedMinute * 6;
      const rad = ((angleDeg - 90) * Math.PI) / 180;
      return {
        x: DIAL_CENTER + r * Math.cos(rad),
        y: DIAL_CENTER + r * Math.sin(rad),
        radius: r,
      };
    }
  };

  const handPos = getHandPosition();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>{dateOnly ? 'Data' : 'Data e hora'}</Text>
              <Text style={styles.subtitle}>
                {String(shownDay).padStart(2, '0')} de {MONTH_NAMES[viewMonth].toLowerCase()} de {viewYear}
                {dateOnly
                  ? ''
                  : ` às ${String(selectedHour).padStart(2, '0')}:${String(selectedMinute).padStart(2, '0')}`}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {/* Barra Superior de Ações Rápidas: Botão Agora e Modo Digitação */}
          <View style={styles.topUtilityRow}>
            <TouchableOpacity
              style={styles.nowChip}
              onPress={handleSetNow}
              activeOpacity={0.7}
            >
              <Ionicons name="flash-outline" size={13} color={colors.accentYellow} />
              <Text style={styles.nowChipText}>{dateOnly ? 'Hoje' : 'Agora'}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.typingModeChip, isTypingMode && styles.typingModeChipActive]}
              onPress={() => {
                // Ao entrar na digitação, os campos partem da data/hora escolhidas no calendário
                if (!isTypingMode) {
                  setManualDateText(
                    `${String(shownDay).padStart(2, '0')}/${String(viewMonth + 1).padStart(2, '0')}/${viewYear}`
                  );
                  setManualTimeText(
                    `${String(selectedHour).padStart(2, '0')}:${String(selectedMinute).padStart(2, '0')}`
                  );
                  setManualError(null);
                }
                setIsTypingMode((prev) => !prev);
                setIsJumpPickerOpen(false);
                Haptics.selectionAsync().catch(() => {});
              }}
              activeOpacity={0.7}
            >
              <Ionicons
                name={isTypingMode ? 'calendar-outline' : 'keypad-outline'}
                size={13}
                color={isTypingMode ? colors.primaryLight : colors.textMuted}
              />
              <Text
                style={[
                  styles.typingModeChipText,
                  isTypingMode && styles.typingModeChipTextActive,
                ]}
              >
                {isTypingMode ? 'Calendário' : 'Digitar data'}
              </Text>
            </TouchableOpacity>
          </View>

          {isTypingMode ? (
            /* MODO DE DIGITAÇÃO DIRETA COM MÁSCARA E VALIDAÇÃO */
            <View style={styles.directTypingContainer}>
              <View style={styles.directTypingField}>
                <Text style={styles.directTypingLabel}>Data (DD/MM/AAAA)</Text>
                <TextInput
                  style={styles.directTypingInput}
                  value={manualDateText}
                  onChangeText={handleManualDateChange}
                  placeholder="DD/MM/AAAA"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="number-pad"
                  maxLength={10}
                />
              </View>

              {dateOnly ? null : (
                <View style={styles.directTypingField}>
                  <Text style={styles.directTypingLabel}>Horário (HH:mm)</Text>
                  <TextInput
                    style={styles.directTypingInput}
                    value={manualTimeText}
                    onChangeText={handleManualTimeChange}
                    placeholder="HH:mm"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={5}
                  />
                </View>
              )}

              {manualError && (
                <Text style={styles.directTypingErrorText}>{manualError}</Text>
              )}

              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.backStepBtn}
                  onPress={() => setIsTypingMode(false)}
                >
                  <Text style={styles.backStepBtnText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={handleConfirmManualTyping}
                >
                  <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
                  <Text style={styles.confirmBtnText}>Confirmar</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <>
              {/* Abas de Etapas (1. Data / 2. Horário) */}
              {dateOnly ? null : (
                <View style={styles.stepTabs}>
                  <TouchableOpacity
                    style={[styles.stepTab, step === 'date' && styles.stepTabActive]}
                    onPress={() => setStep('date')}
                  >
                    <Ionicons
                      name="calendar-outline"
                      size={16}
                      color={step === 'date' ? colors.primaryLight : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.stepTabText,
                        step === 'date' && styles.stepTabTextActive,
                      ]}
                    >
                      1. Data
                    </Text>
                  </TouchableOpacity>
  
                  <TouchableOpacity
                    style={[styles.stepTab, step === 'time' && styles.stepTabActive]}
                    onPress={() => setStep('time')}
                  >
                    <Ionicons
                      name="time-outline"
                      size={16}
                      color={step === 'time' ? colors.primaryLight : colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.stepTabText,
                        step === 'time' && styles.stepTabTextActive,
                      ]}
                    >
                      2. Horário
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* STEP 1: CALENDÁRIO */}
              {step === 'date' ? (
                <View style={styles.calendarBody}>
                  {/* Month Navigation com Jump Picker */}
                  <View style={styles.monthNav}>
                    <TouchableOpacity
                      style={styles.navBtn}
                      onPress={handlePrevMonth}
                      accessibilityRole="button"
                      accessibilityLabel="Mês anterior"
                    >
                      <Ionicons
                        name="chevron-back"
                        size={20}
                        color={colors.textPrimary}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.monthTitleBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`${MONTH_NAMES[viewMonth]} de ${viewYear}. Escolher mês e ano`}
                      onPress={() => {
                        setIsJumpPickerOpen((prev) => !prev);
                        Haptics.selectionAsync().catch(() => {});
                      }}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.monthTitle}>
                        {MONTH_NAMES[viewMonth]} {viewYear}
                      </Text>
                      <Ionicons
                        name={isJumpPickerOpen ? 'chevron-up' : 'chevron-down'}
                        size={16}
                        color={colors.primaryLight}
                      />
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.navBtn}
                      onPress={handleNextMonth}
                      accessibilityRole="button"
                      accessibilityLabel="Próximo mês"
                    >
                      <Ionicons
                        name="chevron-forward"
                        size={20}
                        color={colors.textPrimary}
                      />
                    </TouchableOpacity>
                  </View>

                  {isJumpPickerOpen ? (
                    /* SELETOR RÁPIDO DE ANO E MÊS (JUMP PICKER) */
                    <View style={styles.jumpPickerContainer}>
                      <Text style={styles.jumpSectionLabel}>Ano</Text>
                      {/* Grade sem rolagem lateral: anos em volta do ano atual */}
                      <View style={styles.jumpYearGrid}>
                        {yearOptions.map((y) => {
                          const isYearSelected = viewYear === y;
                          return (
                            <TouchableOpacity
                              key={y}
                              style={[
                                styles.jumpYearPill,
                                isYearSelected && styles.jumpYearPillActive,
                              ]}
                              onPress={() => {
                                setViewYear(y);
                                Haptics.selectionAsync().catch(() => {});
                              }}
                            >
                              <Text
                                style={[
                                  styles.jumpYearText,
                                  isYearSelected && styles.jumpYearTextActive,
                                ]}
                              >
                                {y}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <Text style={styles.jumpSectionLabel}>Mês</Text>
                      <View style={styles.jumpMonthGrid}>
                        {MONTH_NAMES.map((mName, mIdx) => {
                          const isMonthSelected = viewMonth === mIdx;
                          return (
                            <TouchableOpacity
                              key={mName}
                              style={[
                                styles.jumpMonthPill,
                                isMonthSelected && styles.jumpMonthPillActive,
                              ]}
                              onPress={() => {
                                setViewMonth(mIdx);
                                setIsJumpPickerOpen(false);
                                Haptics.selectionAsync().catch(() => {});
                              }}
                            >
                              <Text
                                style={[
                                  styles.jumpMonthText,
                                  isMonthSelected && styles.jumpMonthTextActive,
                                ]}
                              >
                                {mName.slice(0, 3)}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ) : (
                    <>
                      {/* Week Day Labels */}
                      <View style={styles.weekRow}>
                        {WEEK_DAYS.map((wd, i) => (
                          <Text key={i} style={styles.weekDayText}>
                            {wd}
                          </Text>
                        ))}
                      </View>

                      {/* Calendar Grid */}
                      <View style={styles.grid}>
                        {Array.from({ length: firstDay }).map((_, i) => (
                          <View key={`empty-${i}`} style={styles.dayCell} />
                        ))}

                        {Array.from({ length: daysInCurrentMonth }).map((_, i) => {
                          const day = i + 1;
                          const isSelected = day === shownDay;
                          return (
                            <TouchableOpacity
                              key={`day-${day}`}
                              style={[
                                styles.dayCell,
                                isSelected && styles.dayCellSelected,
                              ]}
                              onPress={() => setSelectedDay(day)}
                            >
                              <Text
                                style={[
                                  styles.dayText,
                                  isSelected && styles.dayTextSelected,
                                ]}
                              >
                                {day}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <TouchableOpacity
                        style={styles.nextStepBtn}
                        onPress={dateOnly ? handleSave : () => setStep('time')}
                      >
                        <Text style={styles.nextStepBtnText}>
                          {dateOnly ? 'Usar esta data' : 'Avançar para Horário'}
                        </Text>
                        <Ionicons
                          name={dateOnly ? 'checkmark' : 'arrow-forward'}
                          size={16}
                          color={colors.onPrimary}
                        />
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              ) : (
            /* STEP 2: HORÁRIO COM RELÓGIO CIRCULAR ARRASTÁVEL (ESTILO GOOGLE) */
            <ScrollView
              style={styles.timeBody}
              contentContainerStyle={{ alignItems: 'center' }}
              showsVerticalScrollIndicator={false}
            >
              {/* Display Digital do Horário com Cards Clicáveis */}
              <View style={styles.timeDisplaySelector}>
                <TouchableOpacity
                  style={[
                    styles.timeCardPill,
                    timePickerMode === 'hour' && styles.timeCardPillActive,
                  ]}
                  onPress={() => setTimePickerMode('hour')}
                >
                  <Text
                    style={[
                      styles.timeCardDigit,
                      timePickerMode === 'hour' && styles.timeCardDigitActive,
                    ]}
                  >
                    {String(selectedHour).padStart(2, '0')}
                  </Text>
                  <Text style={styles.timeCardSub}>HORAS</Text>
                </TouchableOpacity>

                <Text style={styles.timeSeparator}>:</Text>

                <TouchableOpacity
                  style={[
                    styles.timeCardPill,
                    timePickerMode === 'minute' && styles.timeCardPillActive,
                  ]}
                  onPress={() => setTimePickerMode('minute')}
                >
                  <Text
                    style={[
                      styles.timeCardDigit,
                      timePickerMode === 'minute' && styles.timeCardDigitActive,
                    ]}
                  >
                    {String(selectedMinute).padStart(2, '0')}
                  </Text>
                  <Text style={styles.timeCardSub}>MINUTOS</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.clockInstructionText}>
                {timePickerMode === 'hour'
                  ? 'Arraste o ponteiro para a hora'
                  : 'Arraste o ponteiro para os minutos'}
              </Text>

              {/* RELÓGIO ANALÓGICO COM PONTEIRO ARRASTÁVEL */}
              <View
                ref={dialRef}
                style={styles.clockDial}
                {...(panResponder ? panResponder.panHandlers : {})}
              >
                {/* SVG desenhando o ponteiro e o pivô central */}
                <Svg
                  width={DIAL_SIZE}
                  height={DIAL_SIZE}
                  style={StyleSheet.absoluteFill}
                  pointerEvents="none"
                >
                  {/* Linha do ponteiro */}
                  <Line
                    x1={DIAL_CENTER}
                    y1={DIAL_CENTER}
                    x2={handPos.x}
                    y2={handPos.y}
                    stroke={colors.primary}
                    strokeWidth={2.5}
                  />
                  {/* Círculo central */}
                  <Circle
                    cx={DIAL_CENTER}
                    cy={DIAL_CENTER}
                    r={4}
                    fill={colors.primary}
                  />
                  {/* Círculo da ponta do ponteiro */}
                  <Circle
                    cx={handPos.x}
                    cy={handPos.y}
                    r={16}
                    fill={colors.primary}
                  />
                </Svg>

                {/* NÚMEROS DO RELÓGIO */}
                {timePickerMode === 'hour' ? (
                  <>
                    {/* Anel Externo de Horas (1 a 12) */}
                    {[12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(
                      (num, index) => {
                        const angleDeg = index * 30;
                        const rad = ((angleDeg - 90) * Math.PI) / 180;
                        const numX =
                          DIAL_CENTER + OUTER_RADIUS * Math.cos(rad);
                        const numY =
                          DIAL_CENTER + OUTER_RADIUS * Math.sin(rad);
                        const isSelected = selectedHour === num;

                        return (
                          <View
                            key={`h-out-${num}`}
                            style={[
                              styles.clockNumberWrap,
                              { left: numX - 14, top: numY - 14 },
                            ]}
                            pointerEvents="none"
                          >
                            <Text
                              style={[
                                styles.clockNumberText,
                                isSelected && styles.clockNumberTextSelected,
                              ]}
                            >
                              {num}
                            </Text>
                          </View>
                        );
                      }
                    )}

                    {/* Anel Interno de Horas (00, 13 a 23) */}
                    {[0, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23].map(
                      (num, index) => {
                        const angleDeg = index * 30;
                        const rad = ((angleDeg - 90) * Math.PI) / 180;
                        const numX =
                          DIAL_CENTER + INNER_RADIUS * Math.cos(rad);
                        const numY =
                          DIAL_CENTER + INNER_RADIUS * Math.sin(rad);
                        const isSelected = selectedHour === num;

                        return (
                          <View
                            key={`h-in-${num}`}
                            style={[
                              styles.clockNumberWrap,
                              { left: numX - 14, top: numY - 14 },
                            ]}
                            pointerEvents="none"
                          >
                            <Text
                              style={[
                                styles.clockInnerNumberText,
                                isSelected && styles.clockNumberTextSelected,
                              ]}
                            >
                              {num === 0 ? '00' : num}
                            </Text>
                          </View>
                        );
                      }
                    )}
                  </>
                ) : (
                  /* Modo Minutos (00, 05, 10, ... 55) */
                  <>
                    {[0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55].map(
                      (num, index) => {
                        const angleDeg = index * 30;
                        const rad = ((angleDeg - 90) * Math.PI) / 180;
                        const numX =
                          DIAL_CENTER + OUTER_RADIUS * Math.cos(rad);
                        const numY =
                          DIAL_CENTER + OUTER_RADIUS * Math.sin(rad);
                        const isSelected = selectedMinute === num;

                        return (
                          <View
                            key={`m-${num}`}
                            style={[
                              styles.clockNumberWrap,
                              { left: numX - 14, top: numY - 14 },
                            ]}
                            pointerEvents="none"
                          >
                            <Text
                              style={[
                                styles.clockNumberText,
                                isSelected && styles.clockNumberTextSelected,
                              ]}
                            >
                              {String(num).padStart(2, '0')}
                            </Text>
                          </View>
                        );
                      }
                    )}
                  </>
                )}
              </View>

              {/* ENTRADA MANUAL LOGO ABAIXO DO RELÓGIO COM O TECLADO NUMÉRICO */}
              <View style={styles.manualInputCard}>
                <View style={styles.manualInputHeader}>
                  <Ionicons
                    name="keypad-outline"
                    size={15}
                    color={colors.primaryLight}
                  />
                  <Text style={styles.manualInputLabel}>
                    Ou digite o horário exato:
                  </Text>
                </View>

                <View style={styles.manualInputInputsRow}>
                  <View
                    style={[
                      styles.timeBox,
                      timePickerMode === 'hour' && styles.timeBoxActive,
                    ]}
                  >
                    <TextInput
                      ref={hourInputRef}
                      style={styles.timeBoxInput}
                      value={hourInputValue}
                      onChangeText={handleHourTextChange}
                      onFocus={() => {
                        setTimePickerMode('hour');
                        setIsTypingHour(true);
                        setTypedHour('');
                      }}
                      onBlur={() => {
                        setIsTypingHour(false);
                      }}
                      keyboardType="number-pad"
                      maxLength={2}
                      selectTextOnFocus
                    />
                    <Text style={styles.timeBoxSub}>Horas (0-23)</Text>
                  </View>

                  <Text style={styles.manualColon}>:</Text>

                  <View
                    style={[
                      styles.timeBox,
                      timePickerMode === 'minute' && styles.timeBoxActive,
                    ]}
                  >
                    <TextInput
                      ref={minuteInputRef}
                      style={styles.timeBoxInput}
                      value={minuteInputValue}
                      onChangeText={handleMinuteTextChange}
                      onFocus={() => {
                        setTimePickerMode('minute');
                        setIsTypingMinute(true);
                        setTypedMinute('');
                      }}
                      onBlur={() => {
                        setIsTypingMinute(false);
                      }}
                      keyboardType="number-pad"
                      maxLength={2}
                      selectTextOnFocus
                    />
                    <Text style={styles.timeBoxSub}>Minutos (0-59)</Text>
                  </View>
                </View>
              </View>

              {/* Botões de Ação */}
              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.backStepBtn}
                  onPress={() => setStep('date')}
                >
                  <Ionicons
                    name="arrow-back"
                    size={16}
                    color={colors.textSecondary}
                  />
                  <Text style={styles.backStepBtnText}>Voltar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.confirmBtn}
                  onPress={handleSave}
                >
                  <Ionicons name="checkmark" size={18} color={colors.onPrimary} />
                  <Text style={styles.confirmBtnText}>Confirmar</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
        </>
      )}
    </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  container: {
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    width: '100%',
    maxWidth: 380,
    maxHeight: '94%',
    overflow: 'hidden',
    shadowColor: colors.shadow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 11,
    color: colors.primaryLight,
    marginTop: 2,
    fontWeight: '500',
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepTabs: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceElevated,
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  stepTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    borderRadius: 8,
    gap: 6,
  },
  stepTabActive: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  stepTabText: {
    fontSize: 12,
    color: colors.textMuted,
    fontWeight: '600',
  },
  stepTabTextActive: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  calendarBody: {
    padding: 16,
  },
  monthNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  navBtn: {
    width: layout.touchTarget,
    height: layout.touchTarget,
    borderRadius: layout.touchTarget / 2,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 8,
  },
  weekDayText: {
    width: 38,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    marginVertical: 2,
  },
  dayCellSelected: {
    backgroundColor: colors.primary,
  },
  dayText: {
    fontSize: 13,
    fontWeight: '500',
    color: colors.textPrimary,
  },
  dayTextSelected: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  nextStepBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: 14,
    marginTop: 14,
    gap: 6,
  },
  nextStepBtnText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  timeBody: {
    width: '100%',
    padding: 14,
  },
  timeDisplaySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 6,
  },
  timeCardPill: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    paddingVertical: 6,
    paddingHorizontal: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    minWidth: 74,
  },
  timeCardPillActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  timeCardDigit: {
    fontSize: 28,
    fontWeight: '800',
    color: colors.textSecondary,
  },
  timeCardDigitActive: {
    color: colors.primaryLight,
  },
  timeCardSub: {
    fontSize: 9,
    fontWeight: '700',
    color: colors.textMuted,
    letterSpacing: 0.5,
  },
  timeSeparator: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.textMuted,
    paddingBottom: 10,
  },
  clockInstructionText: {
    fontSize: 11,
    color: colors.textMuted,
    marginBottom: 8,
    textAlign: 'center',
  },
  clockDial: {
    width: DIAL_SIZE,
    height: DIAL_SIZE,
    borderRadius: DIAL_SIZE / 2,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
    marginBottom: 12,
  },
  clockNumberWrap: {
    position: 'absolute',
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clockNumberText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  clockInnerNumberText: {
    fontSize: 10,
    fontWeight: '600',
    color: colors.textMuted,
  },
  clockNumberTextSelected: {
    color: colors.onPrimary,
    fontWeight: '800',
  },
  manualInputCard: {
    width: '100%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 12,
  },
  manualInputHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  manualInputLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textMuted,
  },
  manualInputInputsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  timeBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 4,
    alignItems: 'center',
  },
  timeBoxActive: {
    borderColor: colors.primary,
  },
  timeBoxInput: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    width: '100%',
    padding: 0,
  },
  timeBoxSub: {
    fontSize: 9,
    color: colors.textMuted,
  },
  manualColon: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.textMuted,
  },
  actionsRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginBottom: 8,
  },
  backStepBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    borderRadius: 14,
    gap: 6,
  },
  backStepBtnText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  confirmBtn: {
    flex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.income,
    paddingVertical: 12,
    borderRadius: 14,
    gap: 6,
  },
  confirmBtnText: {
    color: colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  topUtilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 4,
    gap: 8,
  },
  nowChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: withAlpha(colors.warning, 0.15),
    borderWidth: 1,
    borderColor: withAlpha(colors.warning, 0.4),
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    gap: 5,
  },
  nowChipText: {
    color: colors.accentYellow,
    fontSize: 12,
    fontWeight: '700',
  },
  typingModeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    gap: 5,
  },
  typingModeChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  typingModeChipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  typingModeChipTextActive: {
    color: colors.primaryLight,
    fontWeight: '700',
  },
  directTypingContainer: {
    padding: 16,
    gap: 14,
  },
  directTypingField: {
    gap: 6,
  },
  directTypingLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  directTypingInput: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  directTypingErrorText: {
    color: colors.accentRed,
    fontSize: 12,
    fontWeight: '600',
  },
  monthTitleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: layout.touchTarget,
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 8,
    backgroundColor: colors.surfaceElevated,
  },
  jumpPickerContainer: {
    paddingVertical: 8,
    gap: 12,
  },
  jumpSectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginBottom: 4,
  },
  jumpYearGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  jumpYearScroll: {
    maxHeight: 40,
  },
  jumpYearScrollContent: {
    gap: 8,
  },
  jumpYearPill: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  jumpYearPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  jumpYearText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  jumpYearTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
  jumpMonthGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
  },
  jumpMonthPill: {
    width: '22%',
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
  },
  jumpMonthPillActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  jumpMonthText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  jumpMonthTextActive: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
});
