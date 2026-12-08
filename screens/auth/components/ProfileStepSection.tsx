import React from 'react';
import { View, Text } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { MotiView, MotiText } from 'moti';
import { colors } from '../../../constants/colors';
import { spacing } from '../../../constants/spacing';
import { ReduceMotion } from 'react-native-reanimated';
import { textStyles, typography } from '../../../constants/texts';

interface ProfileStepSectionProps {
  /** Text, eller text med inbäddade delar (t.ex. en siffra som räknas upp) */
  title: React.ReactNode;
  description: string;
  /** Summary row under the content; omitted when summaryValue is not set */
  summaryIconName?: React.ComponentProps<typeof MaterialIcons>['name'];
  summaryLabel?: string;
  summaryValue?: string;
  /** Centrera innehållet (hjulväljare); annars ligger det direkt under rubriken */
  centerContent?: boolean;
  children: React.ReactNode;
}

const ProfileStepSection: React.FC<ProfileStepSectionProps> = ({
  title,
  description,
  summaryIconName,
  summaryLabel,
  summaryValue,
  centerContent = false,
  children,
}) => {
  return (
    <MotiView
      from={{ opacity: 0, translateY: 18 }}
      animate={{ opacity: 1, translateY: 0 }}
      transition={{ type: 'timing', duration: 380, reduceMotion: ReduceMotion.Never }}
      style={{
        width: '100%',
        flex: 1,
      }}
    >
      <MotiView
        from={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'timing', duration: 420, delay: 60, reduceMotion: ReduceMotion.Never }}
      >
        <MotiView
          from={{ opacity: 0, translateY: -10 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: 'timing', duration: 410, delay: 80, reduceMotion: ReduceMotion.Never }}
          style={{
            gap: spacing.sm,
          }}
        >
          <MotiText
            from={{ opacity: 0, translateY: 12 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: 'timing', duration: 450, delay: 120, reduceMotion: ReduceMotion.Never }}
            style={{
              ...textStyles.onboardingTitle,
            }}
          >
            {title}
          </MotiText>
          <MotiView
            from={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ type: 'timing', duration: 440, delay: 200, reduceMotion: ReduceMotion.Never }}
            style={{       
              borderRadius: spacing.borderRadius,
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing.xs,
            }}
          >
            <MotiText
              from={{ opacity: 0, translateY: 10 }}
              animate={{ opacity: 1, translateY: 0 }}
              transition={{ type: 'timing', duration: 440, delay: 230, reduceMotion: ReduceMotion.Never }}
              style={{
                ...textStyles.onboardingBody,
                flexShrink: 1,
              }}
            >
              {description}
            </MotiText>
          </MotiView>
        </MotiView>
      </MotiView>

      <MotiView
        from={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'timing', duration: 430, delay: 200, reduceMotion: ReduceMotion.Never }}
        style={{
          width: '100%',
          gap: spacing.md,
          flex: 1,
          justifyContent: centerContent ? 'center' : 'flex-start',
          paddingTop: centerContent ? 0 : spacing.xl,
        }}
      >
        {children}
      </MotiView>

      {summaryValue != null && summaryIconName && (
        <MotiView
          from={{ opacity: 0, translateY: 14 }}
          animate={{ opacity: 1, translateY: 0 }}
          transition={{ type: 'timing', duration: 450, delay: 250, reduceMotion: ReduceMotion.Never }}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: spacing.sm,
            marginBottom: spacing.xl,
          }}
        >
          <MotiView
            from={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'timing', duration: 360, delay: 320, reduceMotion: ReduceMotion.Never }}
          >
            <MaterialIcons name={summaryIconName} size={18} color={colors.text.secondary} />
          </MotiView>
          <MotiText
            from={{ opacity: 0, translateY: 10 }}
            animate={{ opacity: 1, translateY: 0 }}
            transition={{ type: 'timing', duration: 420, delay: 350, reduceMotion: ReduceMotion.Never }}
            style={{
              ...typography.body,
              color: colors.text.secondary,
            }}
          >
            {summaryLabel}{' '}
            <Text
              style={{
                ...typography.bodySemiBold,
                color: colors.text.primary,
              }}
            >
              {summaryValue}
            </Text>
          </MotiText>
        </MotiView>
      )}
    </MotiView>
  );
};

export default ProfileStepSection;
