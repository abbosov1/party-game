import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import { MafiaRole } from '../types';

interface RoleBadgeProps {
  role: MafiaRole | string;
  size?: 'small' | 'large' | 'banner';
  showDescription?: boolean;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({
  role,
  size = 'small',
  showDescription = false,
}) => {
  const getRoleConfig = (r: string) => {
    switch (r.toLowerCase()) {
      case 'don':
        return {
          title: 'MAFIA DON (ДОН МАФИИ)',
          team: 'BLACK TEAM (МАФИЯ)',
          color: '#dc2626',
          bgColor: 'rgba(220, 38, 38, 0.2)',
          icon: <FontAwesome5 name="crown" size={size === 'large' ? 32 : 14} color="#dc2626" />,
          desc: 'Boss of the Mafia. Directs the night attacks and searches for the Komissar (Sheriff) each night.',
        };
      case 'mafia':
        return {
          title: 'MAFIA (МАФИЯ)',
          team: 'BLACK TEAM (МАФИЯ)',
          color: '#ef4444',
          bgColor: 'rgba(239, 68, 68, 0.15)',
          icon: <FontAwesome5 name="user-secret" size={size === 'large' ? 32 : 14} color="#ef4444" />,
          desc: 'Knows accomplices. Votes at night to eliminate peaceful citizens. Poses as an honest citizen during day debates.',
        };
      case 'sheriff':
      case 'detective':
      case 'komissar':
        return {
          title: 'KOMISSAR (ШЕРИФ)',
          team: 'RED TEAM (МИРНЫЕ)',
          color: '#3b82f6',
          bgColor: 'rgba(59, 130, 246, 0.15)',
          icon: <FontAwesome5 name="shield-alt" size={size === 'large' ? 30 : 14} color="#3b82f6" />,
          desc: 'Leader of the peaceful citizens. Wakes up at night to check a suspect (Red vs Black) or fire a lethal shot.',
        };
      case 'doctor':
        return {
          title: 'DOCTOR (ДОКТОР)',
          team: 'RED TEAM (МИРНЫЕ)',
          color: '#10b981',
          bgColor: 'rgba(16, 185, 129, 0.15)',
          icon: <FontAwesome5 name="user-md" size={size === 'large' ? 32 : 14} color="#10b981" />,
          desc: 'Heals one player each night. Can heal yourself once per game. Cannot heal the same player two nights in a row.',
        };
      case 'jester':
        return {
          title: 'JESTER (ШУТ / МАНЬЯК)',
          team: 'NEUTRAL (ОДИНОЧКА)',
          color: '#f59e0b',
          bgColor: 'rgba(245, 158, 11, 0.15)',
          icon: <MaterialCommunityIcons name="drama-masks" size={size === 'large' ? 34 : 16} color="#f59e0b" />,
          desc: 'Your objective is to act suspicious and get voted out during the day trial. If you are executed, YOU WIN ALONE!',
        };
      default:
        return {
          title: 'CIVILIAN (МИРНЫЙ ЖИТЕЛЬ)',
          team: 'RED TEAM (МИРНЫЕ)',
          color: '#8b5cf6',
          bgColor: 'rgba(139, 92, 246, 0.15)',
          icon: <FontAwesome5 name="user-tie" size={size === 'large' ? 30 : 14} color="#8b5cf6" />,
          desc: 'Sleeps at night. Your primary weapons are logic, speech analysis, and voting during the daytime court.',
        };
    }
  };

  const config = getRoleConfig(role);

  // Persistent header banner visible throughout the entire game
  if (size === 'banner') {
    return (
      <View style={[styles.banner, { borderColor: config.color, backgroundColor: config.bgColor }]}>
        <View style={styles.bannerLeft}>
          {config.icon}
          <View style={{ marginLeft: 8 }}>
            <Text style={styles.bannerSubtitle}>YOUR ROLE:</Text>
            <Text style={[styles.bannerTitle, { color: config.color }]}>{config.title}</Text>
          </View>
        </View>
        <View style={[styles.teamPill, { backgroundColor: config.color }]}>
          <Text style={styles.teamText}>{config.team.split(' ')[0]}</Text>
        </View>
      </View>
    );
  }

  if (size === 'large') {
    return (
      <View style={[styles.largeCard, { borderColor: config.color }]}>
        <View style={[styles.largeIconCircle, { backgroundColor: config.bgColor }]}>
          {config.icon}
        </View>
        <Text style={[styles.largeTitle, { color: config.color }]}>{config.title}</Text>
        <View style={[styles.teamBadge, { borderColor: config.color }]}>
          <Text style={[styles.teamBadgeText, { color: config.color }]}>{config.team}</Text>
        </View>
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
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1.5,
    marginHorizontal: 16,
    marginVertical: 6,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bannerSubtitle: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  teamPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  teamText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
  },
  largeCard: {
    backgroundColor: '#111827',
    borderRadius: 16,
    borderWidth: 2,
    padding: 20,
    alignItems: 'center',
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
    marginBottom: 6,
  },
  teamBadge: {
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginBottom: 12,
  },
  teamBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  largeDescription: {
    color: '#cbd5e1',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
});
