import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import { MafiaRole } from '../types';

interface RoleBadgeProps {
  role: MafiaRole | string;
  size?: 'small' | 'large';
  showDescription?: boolean;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({
  role,
  size = 'small',
  showDescription = false,
}) => {
  const getRoleConfig = (r: string) => {
    switch (r.toLowerCase()) {
      case 'mafia':
        return {
          title: 'CAMPUS MAFIA',
          color: '#ef4444',
          bgColor: 'rgba(239, 68, 68, 0.15)',
          icon: <FontAwesome5 name="user-secret" size={size === 'large' ? 32 : 14} color="#ef4444" />,
          desc: 'Vote with fellow Mafia during the Night to eliminate students without being caught.',
        };
      case 'doctor':
        return {
          title: 'STUDENT DOCTOR',
          color: '#10b981',
          bgColor: 'rgba(16, 185, 129, 0.15)',
          icon: <FontAwesome5 name="user-md" size={size === 'large' ? 32 : 14} color="#10b981" />,
          desc: 'Choose one student each night to heal and protect from Mafia attacks.',
        };
      case 'detective':
        return {
          title: 'CAMPUS DETECTIVE',
          color: '#3b82f6',
          bgColor: 'rgba(59, 130, 246, 0.15)',
          icon: <FontAwesome5 name="search" size={size === 'large' ? 30 : 14} color="#3b82f6" />,
          desc: 'Investigate one student each night to discover if they are Mafia or Innocent.',
        };
      case 'jester':
        return {
          title: 'THE EXPELLED JESTER',
          color: '#f59e0b',
          bgColor: 'rgba(245, 158, 11, 0.15)',
          icon: <MaterialCommunityIcons name="drama-masks" size={size === 'large' ? 34 : 16} color="#f59e0b" />,
          desc: 'Your sole mission is to act suspicious and get voted out during the day! If you are lynched, YOU WIN ALONE!',
        };
      default:
        return {
          title: 'HONEST STUDENT',
          color: '#8b5cf6',
          bgColor: 'rgba(139, 92, 246, 0.15)',
          icon: <FontAwesome5 name="user-graduate" size={size === 'large' ? 30 : 14} color="#8b5cf6" />,
          desc: 'Use daytime debates, clues, and voting to find and expel the undercover Mafia.',
        };
    }
  };

  const config = getRoleConfig(role);

  if (size === 'large') {
    return (
      <View style={[styles.largeCard, { borderColor: config.color }]}>
        <View style={[styles.largeIconCircle, { backgroundColor: config.bgColor }]}>
          {config.icon}
        </View>
        <Text style={[styles.largeTitle, { color: config.color }]}>{config.title}</Text>
        {showDescription && <Text style={styles.largeDescription}>{config.desc}</Text>}
      </View>
    );
  }

  return (
    <View style={[styles.badge, { backgroundColor: config.bgColor, borderColor: config.color }]}>
      {config.icon}
      <Text style={[styles.badgeText, { color: config.color }]}>{config.title}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    gap: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  largeCard: {
    backgroundColor: '#111827',
    borderRadius: 16,
    borderWidth: 2,
    padding: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
    marginVertical: 12,
  },
  largeIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  largeTitle: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 8,
  },
  largeDescription: {
    color: '#cbd5e1',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
