/PROG  C001INIT
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "Case 1 init";
PROG_SIZE	= 0;
CREATE		= DATE 26-12-14  TIME 12:00:00;
MODIFIED	= DATE 26-12-14  TIME 12:00:00;
FILE_NAME	= ;
VERSION		= 0;
LINE_COUNT	= 0;
MEMORY_SIZE	= 0;
PROTECT		= READ_WRITE;
TCD:  STACK_SIZE	= 0,
      TASK_PRIORITY	= 50,
      TIME_SLICE	= 0,
      BUSY_LAMP_OFF	= 0,
      ABORT_REQUEST	= 0,
      PAUSE_REQUEST	= 0;
DEFAULT_GROUP	= 1,*,*,*,*;
CONTROL_CODE	= 00000000 00000000;
/APPL
/MN
   1:  ! Case 1: initialise (Resetting) ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! Gripper must be empty, then open ;
   5:  ! it and go home: straight up ;
   6:  ! first. ;
   7:  UTOOL_NUM=1 ;
   8:  GO[3:Step]=1 ;
   9:  IF RI[1:Grip detected]=ON,JMP LBL[90] ;
  10:  CALL GRIPOPN ;
  11:  IF R[5:Grip status]=0,JMP LBL[91] ;
  12:  GO[3:Step]=2 ;
  13:  UFRAME_NUM=0 ;
  14:  PR[10:Work]=LPOS ;
  15:  R[7:Calc]=PR[10,3] ;
  16:  R[8:Calc 2]=PR[1,3] ;
  17:  IF R[7:Calc]>=R[8:Calc 2],JMP LBL[1] ;
  18:  PR[10,3]=R[8:Calc 2] ;
  19:  L PR[10:Work] 250mm/sec FINE ;
  20:  LBL[1] ;
  21:  GO[3:Step]=3 ;
  22:  J PR[1:Home] 30% FINE ;
  23:  R[3:Result]=1 ;
  24:  END ;
  25:  LBL[90] ;
  26:  ! Part in gripper: PLC/operator ;
  27:  ! decide ;
  28:  R[3:Result]=3 ;
  29:  END ;
  30:  LBL[91] ;
  31:  R[3:Result]=2 ;
/POS
/END
