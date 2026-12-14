/PROG  GRIPOPN
/ATTR
OWNER		= MNEDITOR;
COMMENT		= "3FG15 open D80";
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
   1:  ! Open 3FG15 to D80 ;
   2:  ! Version 0.1.0 ;
   3:  ! M-10iD/12, R-30iB Plus ;
   4:  ! Compute Box WebLogic program on ;
   5:  ! DI2: move to D80 mm (TODO). Out: ;
   6:  ! R[5]=1 open, 0 timeout. ;
   7:  R[5:Grip status]=0 ;
   8:  RO[1:Grip close]=OFF ;
   9:  RO[2:Grip open]=ON ;
  10:  WAIT .30(sec) ;
  11:  IF R[30:CBL sim gripper]=1,JMP LBL[2] ;
  12:  R[6:Poll count]=0 ;
  13:  LBL[1] ;
  14:  IF RI[2:Gripper busy]=OFF,JMP LBL[2] ;
  15:  WAIT .10(sec) ;
  16:  R[6:Poll count]=R[6:Poll count]+1 ;
  17:  IF R[6:Poll count]<20,JMP LBL[1] ;
  18:  END ;
  19:  LBL[2] ;
  20:  R[5:Grip status]=1 ;
  21:  DO[5:Part in gripper]=OFF ;
  22:  PAYLOAD[1] ;
/POS
/END
