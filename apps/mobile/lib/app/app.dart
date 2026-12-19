import 'package:flutter/material.dart';

import 'sample_screen.dart';
import 'theme/app_theme.dart';

class SpendSenseApp extends StatelessWidget {
  const SpendSenseApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SpendSense',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.light(),
      home: const SampleScreen(),
    );
  }
}
